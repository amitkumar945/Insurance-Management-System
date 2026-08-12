"""Central error handling so the API always answers with JSON."""
import logging

from marshmallow import ValidationError
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from werkzeug.exceptions import HTTPException, RequestEntityTooLarge

from extensions import db

logger = logging.getLogger(__name__)


def register_error_handlers(app):
    @app.errorhandler(ValidationError)
    def handle_validation_error(err):
        return {"error": "Validation failed", "fields": err.messages}, 422

    @app.errorhandler(RequestEntityTooLarge)
    def handle_too_large(_err):
        limit_mb = app.config["MAX_CONTENT_LENGTH"] // (1024 * 1024)
        return {"error": f"File too large. Maximum size is {limit_mb} MB"}, 413

    @app.errorhandler(IntegrityError)
    def handle_integrity_error(err):
        db.session.rollback()
        logger.warning("Integrity error: %s", err)
        return {
            "error": "That record conflicts with existing data "
            "(a unique field is already in use)"
        }, 409

    @app.errorhandler(SQLAlchemyError)
    def handle_db_error(err):
        db.session.rollback()
        logger.exception("Database error")
        return {"error": "Database error", "detail": str(err.__class__.__name__)}, 500

    @app.errorhandler(HTTPException)
    def handle_http_error(err):
        return {"error": err.description, "status": err.code}, err.code

    @app.errorhandler(Exception)
    def handle_unexpected(err):
        db.session.rollback()
        logger.exception("Unhandled error")
        return {"error": "Internal server error", "detail": str(err)}, 500
