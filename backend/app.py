"""Application factory for the Insurance Management Platform API."""
import logging
import os

from flask import Flask, jsonify

from config import Config, check_production_secrets
from extensions import bcrypt, cors, db, jwt, migrate


def create_app(config_object=Config):
    app = Flask(__name__)
    app.config.from_object(config_object)
    check_production_secrets(app)

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)-8s %(name)s: %(message)s",
    )

    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)
    os.makedirs(app.config["REPORT_FOLDER"], exist_ok=True)

    _init_extensions(app)
    _register_blueprints(app)
    _register_root_routes(app)

    return app


def _init_extensions(app):
    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    bcrypt.init_app(app)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=True,
    )

    # Imported after init_app so the JWT callbacks and models bind correctly.
    import middleware.auth  # noqa: F401  (registers JWT loaders)
    import models  # noqa: F401  (registers tables with SQLAlchemy metadata)

    from middleware import register_error_handlers

    register_error_handlers(app)


def _register_blueprints(app):
    from routes import ALL_BLUEPRINTS

    for blueprint in ALL_BLUEPRINTS:
        app.register_blueprint(blueprint)


def _register_root_routes(app):
    @app.get("/")
    def index():
        return jsonify(
            {
                "name": "Insurance Management Platform API",
                "version": "1.0.0",
                "docs": "/api/health",
                "endpoints": sorted(
                    {
                        str(rule).rsplit("/", 1)[0] if "<" in str(rule) else str(rule)
                        for rule in app.url_map.iter_rules()
                        if str(rule).startswith("/api/")
                    }
                ),
            }
        )

    @app.get("/api/health")
    def health():
        from sqlalchemy import text

        try:
            db.session.execute(text("SELECT 1"))
            database = "connected"
        except Exception as exc:  # pragma: no cover - surfaced in the response
            database = f"error: {exc.__class__.__name__}"
        return jsonify(
            {
                "status": "ok",
                "database": database,
                "engine": db.engine.dialect.name,
            }
        )


app = create_app()


if __name__ == "__main__":
    app.run(
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG", "1") == "1",
    )
