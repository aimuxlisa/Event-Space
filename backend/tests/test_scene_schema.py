"""Общие примеры shared/fixtures/scene: сайт проверяет те же файлы (frontend/tests/unit/editor/scene.test.ts)."""

from pathlib import Path

import pytest
from pydantic import ValidationError

from app.config import REPO_ROOT
from app.modules.projects.scene_schema import SceneDoc

FIXTURES = REPO_ROOT / "shared" / "fixtures" / "scene"


def files(sub: str) -> list[Path]:
    return sorted((FIXTURES / sub).glob("*.json"))


def test_fixtures_present() -> None:
    assert len(files("valid")) >= 4
    assert len(files("invalid")) >= 40


@pytest.mark.parametrize("path", files("valid"), ids=lambda p: p.stem)
def test_valid_fixture_accepted(path: Path) -> None:
    SceneDoc.model_validate_json(path.read_bytes())


@pytest.mark.parametrize("path", files("invalid"), ids=lambda p: p.stem)
def test_invalid_fixture_rejected(path: Path) -> None:
    with pytest.raises(ValidationError):
        SceneDoc.model_validate_json(path.read_bytes())
