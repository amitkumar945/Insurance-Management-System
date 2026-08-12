"""Shared pytest fixtures: an app on a throwaway database plus role clients."""
import os
import sys
import tempfile
from datetime import date, timedelta

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import create_app  # noqa: E402
from config import Config  # noqa: E402
from extensions import db  # noqa: E402
from models import (  # noqa: E402
    Customer,
    PaymentStatus,
    Policy,
    PolicyStatus,
    PolicyType,
    PremiumPayment,
    Role,
    User,
)


@pytest.fixture()
def app():
    upload_dir = tempfile.mkdtemp(prefix="ims-uploads-")
    db_fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(db_fd)

    class TestingConfig(Config):
        TESTING = True
        SQLALCHEMY_DATABASE_URI = f"sqlite:///{db_path}"
        UPLOAD_FOLDER = upload_dir
        JWT_SECRET_KEY = "test-only-jwt-signing-key-at-least-32-bytes-long"

    application = create_app(TestingConfig)
    with application.app_context():
        db.create_all()
        _seed_fixtures()
        yield application
        db.session.remove()
        db.drop_all()

    os.unlink(db_path)


def _seed_fixtures():
    admin = User(name="Admin", email="admin@test.com", role=Role.ADMIN)
    admin.set_password("Admin@123")
    agent = User(name="Agent", email="agent@test.com", role=Role.AGENT)
    agent.set_password("Agent@123")
    customer_login = User(name="Cust One", email="cust@test.com", role=Role.CUSTOMER)
    customer_login.set_password("Cust@1234")
    db.session.add_all([admin, agent, customer_login])
    db.session.flush()

    owned = Customer(
        name="Cust One",
        email="cust@test.com",
        phone="9990001111",
        city="Indore",
        user_id=customer_login.id,
    )
    other = Customer(name="Cust Two", email="other@test.com", phone="9990002222", city="Bhopal")
    db.session.add_all([owned, other])
    db.session.flush()

    policy = Policy(
        policy_number="POL-TEST-0001",
        policy_type=PolicyType.HEALTH,
        premium_amount=12000,
        sum_assured=500000,
        start_date=date.today() - timedelta(days=60),
        end_date=date.today() + timedelta(days=305),
        status=PolicyStatus.ACTIVE,
        customer_id=owned.id,
        created_by_id=agent.id,
    )
    foreign_policy = Policy(
        policy_number="POL-TEST-0002",
        policy_type=PolicyType.MOTOR,
        premium_amount=8000,
        sum_assured=300000,
        start_date=date.today() - timedelta(days=30),
        end_date=date.today() + timedelta(days=335),
        status=PolicyStatus.ACTIVE,
        customer_id=other.id,
        created_by_id=agent.id,
    )
    db.session.add_all([policy, foreign_policy])
    db.session.flush()

    db.session.add(
        PremiumPayment(
            policy_id=policy.id,
            amount=1000,
            due_date=date.today() + timedelta(days=10),
            payment_status=PaymentStatus.PENDING,
        )
    )
    db.session.commit()


@pytest.fixture()
def client(app):
    return app.test_client()


def _token(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.get_json()
    return response.get_json()["access_token"]


class RoleClient:
    """Test client that attaches an Authorization header to every request."""

    def __init__(self, client, token):
        self._client = client
        self._headers = {"Authorization": f"Bearer {token}"}

    def _call(self, method, url, **kwargs):
        headers = {**self._headers, **kwargs.pop("headers", {})}
        return getattr(self._client, method)(url, headers=headers, **kwargs)

    def get(self, url, **kwargs):
        return self._call("get", url, **kwargs)

    def post(self, url, **kwargs):
        return self._call("post", url, **kwargs)

    def put(self, url, **kwargs):
        return self._call("put", url, **kwargs)

    def delete(self, url, **kwargs):
        return self._call("delete", url, **kwargs)


@pytest.fixture()
def admin(client):
    return RoleClient(client, _token(client, "admin@test.com", "Admin@123"))


@pytest.fixture()
def agent(client):
    return RoleClient(client, _token(client, "agent@test.com", "Agent@123"))


@pytest.fixture()
def customer(client):
    return RoleClient(client, _token(client, "cust@test.com", "Cust@1234"))
