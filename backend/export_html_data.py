"""단일 HTML 빌드용 데이터 내보내기 (Dockerfile.html 이 실행).

사용: python export_html_data.py <출력 폴더>
  data.json      웹 버전 API 응답 그대로 + 언어별 이름 + 아이템별 기본 레시피
  expected.json  /api/calculate 결과 — TS 로 옮긴 계산기가 같은 값을 내는지 빌드 중에 비교
  icons/         위 데이터가 쓰는 아이콘 원본
"""

import json
import shutil
import sys
from pathlib import Path

from app import DATA_CLEAN, ICONS_DIR, _load_json, app
from calculator import _find_primary_recipe

PATHS = [
    "/api/items", "/api/recipes", "/api/buildings", "/api/extractors",
    "/api/conveyors", "/api/game-constants", "/api/items/craftable",
]


def _entries(response: dict):
    """응답 안의 {id, displayName, ...} 항목들."""
    for value in response.values():
        if isinstance(value, (list, dict)):
            for entry in value.values() if isinstance(value, dict) else value:
                if isinstance(entry, dict) and "displayName" in entry:
                    yield entry


def _slim(node: dict) -> dict:
    """비교용 체인: 레시피는 id 만."""
    return {**node, "recipe": node["recipe"] and node["recipe"]["id"], "children": [_slim(c) for c in node["children"]]}


def main(out: Path):
    client = app.test_client()

    def get(path: str, lang: str) -> dict:
        res = client.get(path, query_string={"lang": lang})
        assert res.status_code == 200, f"{path}: {res.status_code}"
        return res.get_json()

    languages = client.get("/api/languages").get_json()
    if not languages["languages"]:
        sys.exit("backend/data/clean 에 데이터가 없습니다. dev 에서 초기 설정(/setup)을 먼저 끝내세요.")

    recipes = _load_json(DATA_CLEAN / "recipes.json")
    recipe_by_item = {p["item"]: rid for rid, r in recipes.items() for p in r.get("products", [])}
    primary = {item: _find_primary_recipe(item, recipes) for item in recipe_by_item}
    responses = {path: get(path, languages["default"]) for path in PATHS}

    (out / "icons").mkdir(parents=True, exist_ok=True)
    for icon in {e["iconPath"] for res in responses.values() for e in _entries(res) if e.get("iconPath")}:
        if (ICONS_DIR / icon).is_file():
            (out / "icons" / icon).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ICONS_DIR / icon, out / "icons" / icon)

    (out / "data.json").write_text(json.dumps({
        "languages": languages,
        "names": {
            lang: {e["id"]: e["displayName"] for path in PATHS for e in _entries(get(path, lang))}
            for lang in languages["languages"]
        },
        "defaultRecipes": {item: r["className"] for item, r in primary.items() if r},
        "responses": responses,
    }, ensure_ascii=False), encoding="utf-8")

    # 기본 레시피만 쓴 경우 / 아이템마다 다른 레시피를 고른 경우 (대체 레시피·순환 포함)
    expected = []
    for item in responses["/api/items/craftable"]["items"]:
        for rate, selections in ((60, {}), (7.3, recipe_by_item)):
            body = {"itemId": item["id"], "targetRate": rate, "recipeSelections": selections}
            result = client.post("/api/calculate", json=body, query_string={"lang": languages["default"]}).get_json()
            expected.append({"body": body, "result": {**result, "root": _slim(result["root"])}})
    (out / "expected.json").write_text(json.dumps(expected), encoding="utf-8")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
