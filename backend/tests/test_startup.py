import pkgutil
import sys
import types

import pytest

from app import create_app
from app.config import TestConfig


def test_a_resource_file_without_blp_stops_the_app_with_a_clear_message(monkeypatch):
    broken = pkgutil.ModuleInfo(None, "broken_file", False)
    real = pkgutil.iter_modules
    monkeypatch.setattr(pkgutil, "iter_modules", lambda path: [*real(path), broken])
    monkeypatch.setitem(sys.modules, "app.resources.broken_file", types.ModuleType("broken_file"))

    with pytest.raises(RuntimeError, match=r"app/resources/broken_file\.py defines no `blp`"):
        create_app(TestConfig)


def test_every_resource_file_registers_its_routes(app):
    paths = {rule.rule for rule in app.url_map.iter_rules()}
    assert "/api/health" in paths
    assert "/api/listings" in paths
