import importlib
import pkgutil

from flask import Flask

from app.config import Config
from app.errors import register_error_handlers
from app.extensions import api, cors, db, jwt, migrate
from app.security import register_jwt_handlers


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    db.init_app(app)
    migrate.init_app(app, db)
    cors.init_app(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}})
    jwt.init_app(app)
    register_jwt_handlers(jwt)
    api.init_app(app)

    from app import models, resources  # noqa: F401

    for info in pkgutil.iter_modules(resources.__path__):
        module = importlib.import_module(f"app.resources.{info.name}")
        if hasattr(module, "blp"):
            api.register_blueprint(module.blp)

    register_error_handlers(app)
    return app
