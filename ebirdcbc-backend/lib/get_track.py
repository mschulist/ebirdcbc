import asyncio
import logging

from playwright.async_api import Page
from playwright.async_api import TimeoutError as PlaywrightTimeoutError

from .browser import ebird_page, wait_for_bot_check

logger = logging.getLogger(__name__)

EBIRD_LOGIN_URL = "https://secure.birds.cornell.edu/cassso/login?service=https%3A%2F%2Febird.org%2Flogin%2Fcas%3Fportal%3Debird&locale=en_US"

# Seconds to wait between checklist pages, to go easy on eBird
REQUEST_DELAY_S = 1.0

# Runs in the logged-in page: fetches the checklist HTML and returns the raw
# value of its data-maptrack-data attribute, or null if there is no track.
_EXTRACT_TRACK_JS = """
async (url) => {
    const response = await fetch(url, { redirect: "follow" });
    const html = await response.text();
    // Tracks aren't shown on flagged checklists
    if (html.includes('<h3 id="flagged"')) return null;
    const marker = 'data-maptrack-data="';
    const start = html.indexOf(marker);
    if (start < 0) return null;
    const valueStart = start + marker.length;
    return html.slice(valueStart, html.indexOf('"', valueStart));
}
"""


class EbirdLoginError(RuntimeError):
    """eBird didn't accept the project's eBird username and password."""


async def get_track(
    username: str, password: str, checklist_ids: list[str]
) -> dict[str, list[tuple[float, float]]]:
    """
    Log in to eBird as `username` and scrape the GPS track of each checklist.

    Tracks are only visible to the checklist's owner, so checklists owned by
    someone else come back without one.

    Raises EbirdLoginError if the login fails and EbirdBlockedError if eBird's
    bot protection refuses the browser.

    Returns:
        A dict mapping checklist id to its (lat, lon) track points. Checklists
        without a track are left out.
    """
    track_map: dict[str, list[tuple[float, float]]] = {}

    async with ebird_page() as page:
        await page.goto(EBIRD_LOGIN_URL, wait_until="networkidle")
        await page.fill("#input-user-name", username)
        await page.fill("#input-password", password)
        await page.click("#form-submit")
        # A successful login redirects to ebird.org (via the bot check); a
        # failed one stays on the login page
        try:
            await page.wait_for_url(
                "https://ebird.org/**", wait_until="networkidle", timeout=30_000
            )
        except PlaywrightTimeoutError:
            raise EbirdLoginError(
                f"Couldn't log in to eBird as {username}: check the project's "
                "eBird username and password"
            ) from None
        await wait_for_bot_check(page)

        for i, checklist_id in enumerate(checklist_ids):
            if i > 0:
                await asyncio.sleep(REQUEST_DELAY_S)
            await page.goto(
                f"https://ebird.org/checklist/{checklist_id}",
                wait_until="networkidle",
            )
            await wait_for_bot_check(page)
            pts = await get_track_from_page(page, checklist_id)
            if pts:
                track_map[checklist_id] = pts
                logger.info("Got track for %s", checklist_id)
            else:
                logger.info("No track for %s", checklist_id)

    return track_map


async def get_track_from_page(
    page: Page, checklist_id: str
) -> list[tuple[float, float]] | None:
    track_text = await page.evaluate(
        _EXTRACT_TRACK_JS, f"https://ebird.org/checklist/{checklist_id}"
    )
    if not track_text:
        return None
    return parse_track(track_text)


def parse_track(track_text: str) -> list[tuple[float, float]] | None:
    """
    Parse eBird's "lon,lat,lon,lat,..." track string into (lat, lon) pairs.
    Returns None if the string is malformed.
    """
    try:
        values = [float(v) for v in track_text.split(",")]
    except ValueError:
        return None
    if len(values) % 2 != 0:
        return None
    return [(values[i + 1], values[i]) for i in range(0, len(values), 2)]
