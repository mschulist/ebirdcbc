from .browser import ebird_page, wait_for_bot_check


async def get_trip_report_checklists(trip_report_id: int) -> list[str]:
    """
    Given a trip report id, return a list of checklist ids from the trip report
    """
    url = f"https://ebird.org/tripreport/{trip_report_id}?view=checklists"

    async with ebird_page() as page:
        await page.goto(url, wait_until="networkidle")
        await wait_for_bot_check(page)

        checklists = await page.evaluate(
            """
            () => {
                const list = document.getElementsByClassName("ReportList-checklists")[0];
                if (!list) return null;
                const items = list.getElementsByClassName("ChecklistItem");
                const checklists = [];
                for (const item of items) {
                    checklists.push(item.getElementsByTagName("a")[0].getAttribute("href").slice(11));
                }
                return checklists;
            }
            """
        )

    if checklists is None:
        raise RuntimeError(
            f"No checklist list on trip report {trip_report_id}: the report may "
            "be private or eBird may have changed its page layout"
        )
    return checklists
