import importlib
import pkgutil

from flask import Flask
from werkzeug.middleware.proxy_fix import ProxyFix

from app import dev
from app.cli import activate_agreement, create_admin, expire_stale_records
from app.config import Config
from app.errors import register_error_handlers
from app.extensions import api, cors, db, jwt, limiter, migrate
from app.security import register_jwt_handlers


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)
    if app.config["BEHIND_PROXY"]:
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)

    db.init_app(app)
    migrate.init_app(app, db)
    cors.init_app(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}})
    jwt.init_app(app)
    register_jwt_handlers(jwt)
    limiter.init_app(app)
    api.init_app(app)

    from app import models, resources  # noqa: F401

    for info in pkgutil.iter_modules(resources.__path__):
        module = importlib.import_module(f"app.resources.{info.name}")
        if not hasattr(module, "blp"):
            raise RuntimeError(
                f"app/resources/{info.name}.py defines no `blp`, so its routes would be missing. "
                "Check that the file was copied in full and has not been swapped with another."
            )
        api.register_blueprint(module.blp)

    if app.config["DEV_OUTBOX"]:
        api.register_blueprint(dev.blp)

    register_error_handlers(app)
    app.cli.add_command(create_admin)
    app.cli.add_command(expire_stale_records)
    app.cli.add_command(activate_agreement)
    return app
