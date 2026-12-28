import asyncio
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from playwright.async_api import Error as PlaywrightError
from playwright.async_api import Page, async_playwright


class EbirdBlockedError(RuntimeError):
    """eBird's bot protection (Anubis) refused the browser."""


@asynccontextmanager
async def ebird_page() -> AsyncGenerator[Page]:
    """
    A page in a real (headed) Chromium window, minimized.

    eBird's bot protection (Anubis) rejects headless Chromium but lets a
    normal browser through once it has run the protection's JavaScript
    challenge, so this needs a display. On a Linux server, run the backend
    under a virtual one, e.g. `xvfb-run uv run fastapi run main.py`.
    """
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=False)
        try:
            page = await browser.new_page()
            cdp = await page.context.new_cdp_session(page)
            window = await cdp.send("Browser.getWindowForTarget")
            await cdp.send(
                "Browser.setWindowBounds",
                {
                    "windowId": window["windowId"],
                    "bounds": {"windowState": "minimized"},
                },
            )
            yield page
        finally:
            await browser.close()


async def wait_for_bot_check(page: Page, timeout_s: float = 30) -> None:
    """
    Wait until eBird's bot check (if shown) has let the page through.

    Anubis serves its challenge in place of the requested page, then reloads
    it once the browser solves it. Raises EbirdBlockedError if that doesn't
    happen within `timeout_s`, e.g. because Anubis rejected the browser.
    """
    deadline = asyncio.get_running_loop().time() + timeout_s
    while True:
        try:
            body = await page.evaluate("() => document.body?.innerText ?? ''")
        except PlaywrightError:
            # The page navigated away mid-check (the reload after the challenge)
            body = "Protected by Anubis"
        if "Protected by Anubis" not in body:
            await page.wait_for_load_state("networkidle")
            return
        if "Access Denied" in body or asyncio.get_running_loop().time() > deadline:
            raise EbirdBlockedError(
                f"eBird's bot protection blocked the browser at {page.url}"
            )
        await asyncio.sleep(0.5)
