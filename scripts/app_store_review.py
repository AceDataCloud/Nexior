"""Submit an iOS version without including unrelated review items."""
import time

ROOT = "https://api.appstoreconnect.apple.com/v1"


def check(response):
    if not response.ok:
        try:
            errors = response.json().get("errors", [])
        except ValueError:
            errors = []
        messages = []
        for error in errors:
            messages.append(f"{error.get('code')}: {error.get('detail') or error.get('title')}")
            for resource, causes in (error.get("meta") or {}).get("associatedErrors", {}).items():
                for cause in causes:
                    messages.append(f"{resource} {cause.get('code')}: {cause.get('detail') or cause.get('title')}")
        detail = " | ".join(messages) or response.text[:600]
        raise RuntimeError(f"App Store Connect {response.status_code}: {detail[:4000]}")
    return response.json() if response.content else {}


def draft_items(session, draft_id):
    # Two items suffice to distinguish a sole matching version from a mixed draft.
    page = check(session.get(f"{ROOT}/reviewSubmissions/{draft_id}/items",
                             params={"include": "appStoreVersion", "limit": 2}, timeout=30))
    if page.get("links", {}).get("next"):
        return None
    return [(row.get("relationships", {}).get("appStoreVersion", {}).get("data") or {}).get("id")
            for row in page["data"]]


def draft_for_version(session, app_id, version_id):
    """Prefer a draft containing this version over an empty one."""
    url = f"{ROOT}/reviewSubmissions"
    params = {"filter[app]": app_id, "filter[platform]": "IOS",
              "filter[state]": "READY_FOR_REVIEW", "limit": 200}
    empty = None
    while url:
        page = check(session.get(url, params=params, timeout=30))
        for draft in page["data"]:
            draft_id = draft["id"]
            versions = draft_items(session, draft_id)
            if versions == [version_id]:
                return draft_id, True
            if versions == [] and empty is None:
                empty = draft_id
        url = page.get("links", {}).get("next")
        params = None
    return empty, False


def submit_for_review(session, app_id, version_id):
    drafts_url = f"{ROOT}/reviewSubmissions"
    draft_id, has_version = draft_for_version(session, app_id, version_id)
    if not draft_id:
        payload = {"type": "reviewSubmissions", "attributes": {"platform": "IOS"},
                   "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}
        created = session.post(drafts_url, json={"data": payload}, timeout=30)
        if created.status_code == 409:
            draft_id, has_version = draft_for_version(session, app_id, version_id)
        if not draft_id:
            draft_id = check(created)["data"]["id"]
    add_conflict = None
    if not has_version:
        item = {"type": "reviewSubmissionItems", "relationships": {
            "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": draft_id}},
            "appStoreVersion": {"data": {"type": "appStoreVersions", "id": version_id}},
        }}
        added = session.post(f"{ROOT}/reviewSubmissionItems", json={"data": item}, timeout=30)
        if added.status_code == 409:
            add_conflict = added
        else:
            check(added)

    # Read the selected draft again. A 409 or a concurrent manual edit must never
    # cause us to send a different version or another review item.
    if draft_items(session, draft_id) != [version_id]:
        if add_conflict is not None:
            check(add_conflict)  # A business-rule rejection is not an idempotent add.
        raise RuntimeError(f"Draft {draft_id} does not contain only App Store version {version_id}")
    url = f"{drafts_url}/{draft_id}"
    sent = session.patch(url, json={"data": {"type": "reviewSubmissions", "id": draft_id,
                                            "attributes": {"submitted": True}}}, timeout=30)
    if sent.status_code != 409:
        check(sent)
    for attempt in range(4):
        state = check(session.get(url, timeout=30))["data"]["attributes"]["state"]
        if state in {"WAITING_FOR_REVIEW", "IN_REVIEW", "COMPLETING", "COMPLETE"}:
            print(f"::notice::App Store version {version_id}, review {draft_id}: {state}")
            return
        if state != "READY_FOR_REVIEW" or attempt == 3:
            break
        time.sleep(5)
    raise RuntimeError(f"App Store version {version_id}, review {draft_id}: {state} (submit HTTP {sent.status_code})")
