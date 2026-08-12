"""Populate the database with realistic demo data.

    python seed.py          # create tables (if needed) and seed
    python seed.py --reset  # drop everything first, then seed
"""
import random
import sys
from datetime import date, datetime, timedelta, timezone

from app import create_app
from extensions import db
from models import (
    Claim,
    ClaimStatus,
    Customer,
    Document,
    DocumentType,
    PaymentStatus,
    Policy,
    PolicyStatus,
    PolicyType,
    PremiumPayment,
    Role,
    User,
)
from utils import add_months, generate_reference

random.seed(42)

STAFF = [
    ("Admin User", "admin@insurance.com", Role.ADMIN, "Admin@123"),
    ("Priya Sharma", "priya.agent@insurance.com", Role.AGENT, "Agent@123"),
    ("Rahul Verma", "rahul.agent@insurance.com", Role.AGENT, "Agent@123"),
]

CUSTOMERS = [
    ("Amit Kumar", "amit.kumar@example.com", "9876543210", "Indore", 1994),
    ("Sneha Patel", "sneha.patel@example.com", "9823456781", "Ahmedabad", 1990),
    ("Vikram Singh", "vikram.singh@example.com", "9812345672", "Jaipur", 1985),
    ("Anita Desai", "anita.desai@example.com", "9801234563", "Mumbai", 1992),
    ("Rohit Nair", "rohit.nair@example.com", "9790123454", "Kochi", 1988),
    ("Meera Iyer", "meera.iyer@example.com", "9789012345", "Chennai", 1996),
    ("Karan Malhotra", "karan.malhotra@example.com", "9778901236", "Delhi", 1983),
    ("Divya Reddy", "divya.reddy@example.com", "9767890127", "Hyderabad", 1991),
]

CLAIM_REASONS = [
    "Hospitalisation for a planned surgical procedure with a three-day stay.",
    "Vehicle damage from a rear-end collision at a traffic signal.",
    "Water damage to flooring and furniture after a burst pipe.",
    "Emergency medical treatment while travelling abroad.",
    "Theft of insured household contents reported to the police.",
]

TYPE_RANGES = {
    PolicyType.LIFE: (18000, 60000, 1500000, 5000000),
    PolicyType.HEALTH: (9000, 32000, 300000, 1200000),
    PolicyType.MOTOR: (6000, 18000, 400000, 1500000),
    PolicyType.HOME: (7000, 22000, 800000, 3000000),
    PolicyType.TRAVEL: (2500, 9000, 150000, 600000),
}


def _utc(day):
    return datetime.combine(day, datetime.min.time()).replace(tzinfo=timezone.utc)


def seed(reset=False):
    app = create_app()
    with app.app_context():
        if reset:
            print("Dropping all tables ...")
            db.drop_all()
        db.create_all()

        if User.query.first() is not None:
            print("Database already contains data. Use --reset to rebuild it.")
            return

        # ---------------------------------------------------------------- staff
        staff_users = []
        for name, email, role, password in STAFF:
            user = User(name=name, email=email, role=role, phone="9000000000")
            user.set_password(password)
            db.session.add(user)
            staff_users.append(user)
        db.session.flush()
        admin, *agents = staff_users

        # ------------------------------------------------------------ customers
        customers = []
        for index, (name, email, phone, city, birth_year) in enumerate(CUSTOMERS):
            created = date.today() - timedelta(days=random.randint(20, 330))
            customer = Customer(
                name=name,
                email=email,
                phone=phone,
                city=city,
                dob=date(birth_year, random.randint(1, 12), random.randint(1, 28)),
                address=f"{random.randint(10, 400)}, Sector {random.randint(1, 20)}, "
                f"{city}",
                created_by_id=random.choice(agents).id,
                created_at=_utc(created),
            )
            # Give the first three customers a login so the demo can sign in.
            if index < 3:
                login = User(
                    name=name,
                    email=email,
                    role=Role.CUSTOMER,
                    phone=phone,
                    created_at=_utc(created),
                )
                login.set_password("Customer@123")
                db.session.add(login)
                db.session.flush()
                customer.user_id = login.id
            db.session.add(customer)
            customers.append(customer)
        db.session.flush()

        # ------------------------------------------------------------- policies
        policies = []
        for customer in customers:
            for _ in range(random.randint(1, 3)):
                policy_type = random.choice(PolicyType.ALL)
                pmin, pmax, smin, smax = TYPE_RANGES[policy_type]
                start = date.today() - timedelta(days=random.randint(30, 400))
                end = add_months(start, random.choice([12, 24, 36]))

                policy = Policy(
                    policy_number=generate_reference("POL"),
                    policy_type=policy_type,
                    premium_amount=round(random.uniform(pmin, pmax), 2),
                    sum_assured=round(random.uniform(smin, smax), -3),
                    start_date=start,
                    end_date=end,
                    status=(
                        PolicyStatus.ACTIVE if end >= date.today()
                        else PolicyStatus.EXPIRED
                    ),
                    customer_id=customer.id,
                    created_by_id=random.choice(agents).id,
                    created_at=_utc(start),
                )
                db.session.add(policy)
                policies.append(policy)

        # One policy deliberately expiring soon, to exercise the alerts.
        soon = Policy(
            policy_number=generate_reference("POL"),
            policy_type=PolicyType.HEALTH,
            premium_amount=15400.00,
            sum_assured=500000,
            start_date=date.today() - timedelta(days=350),
            end_date=date.today() + timedelta(days=12),
            status=PolicyStatus.ACTIVE,
            customer_id=customers[0].id,
            created_by_id=agents[0].id,
            created_at=_utc(date.today() - timedelta(days=350)),
        )
        db.session.add(soon)
        policies.append(soon)
        db.session.flush()

        # ------------------------------------------------------------- premiums
        for policy in policies:
            installments = 12
            per = round(float(policy.premium_amount) / installments, 2)
            for index in range(installments):
                due = add_months(policy.start_date, index)
                if due > policy.end_date:
                    break

                payment = PremiumPayment(
                    policy_id=policy.id,
                    amount=per,
                    due_date=due,
                    recorded_by_id=random.choice(agents).id,
                )
                if due < date.today():
                    # Most past instalments are settled; a few slipped.
                    if random.random() < 0.85:
                        payment.payment_status = PaymentStatus.PAID
                        payment.payment_date = due + timedelta(
                            days=random.randint(0, 6)
                        )
                        payment.payment_method = random.choice(
                            ["upi", "card", "netbanking", "bank_transfer"]
                        )
                        payment.reference_number = (
                            f"TXN{random.randint(10**7, 10**8 - 1)}"
                        )
                    else:
                        payment.payment_status = PaymentStatus.OVERDUE
                else:
                    payment.payment_status = PaymentStatus.PENDING
                db.session.add(payment)

        # ---------------------------------------------------------------- claims
        claimable = [p for p in policies if p.status == PolicyStatus.ACTIVE]
        for policy in random.sample(claimable, k=min(9, len(claimable))):
            filed = date.today() - timedelta(days=random.randint(2, 120))
            status = random.choice(
                [
                    ClaimStatus.SUBMITTED,
                    ClaimStatus.UNDER_REVIEW,
                    ClaimStatus.APPROVED,
                    ClaimStatus.APPROVED,
                    ClaimStatus.REJECTED,
                ]
            )
            amount = round(float(policy.sum_assured) * random.uniform(0.03, 0.25), 2)

            claim = Claim(
                claim_number=generate_reference("CLM"),
                claim_amount=amount,
                reason=random.choice(CLAIM_REASONS),
                status=status,
                policy_id=policy.id,
                submission_date=_utc(filed),
                submitted_by_id=(
                    policy.customer.user_id or random.choice(agents).id
                ),
                assigned_to_id=random.choice(agents).id,
            )
            if status in (ClaimStatus.APPROVED, ClaimStatus.REJECTED):
                claim.reviewed_by_id = random.choice(agents).id
                claim.reviewed_at = _utc(filed + timedelta(days=random.randint(2, 15)))
                if status == ClaimStatus.APPROVED:
                    claim.approved_amount = round(amount * random.uniform(0.7, 1.0), 2)
                    claim.review_notes = "Documents verified. Settlement approved."
                else:
                    claim.review_notes = (
                        "Claim falls outside the policy cover. Rejected."
                    )
            db.session.add(claim)

        # ------------------------------------------------------------- documents
        # Metadata only: no files are written, so downloads will 404 until a
        # real upload happens through the API.
        for customer in customers[:4]:
            for doc_type in (DocumentType.IDENTITY, DocumentType.ADDRESS_PROOF):
                db.session.add(
                    Document(
                        file_name=f"{doc_type}_{customer.id}.pdf",
                        stored_name=f"seed-{customer.id}-{doc_type}.pdf",
                        file_path=f"/seed/placeholder/{customer.id}-{doc_type}.pdf",
                        doc_type=doc_type,
                        mime_type="application/pdf",
                        file_size=random.randint(80_000, 400_000),
                        is_verified=random.random() < 0.6,
                        customer_id=customer.id,
                        uploaded_by_id=admin.id,
                    )
                )

        db.session.commit()

        print("\nSeed complete.")
        print(f"  users     : {User.query.count()}")
        print(f"  customers : {Customer.query.count()}")
        print(f"  policies  : {Policy.query.count()}")
        print(f"  claims    : {Claim.query.count()}")
        print(f"  payments  : {PremiumPayment.query.count()}")
        print(f"  documents : {Document.query.count()}")
        print("\nDemo logins")
        print("  admin     : admin@insurance.com / Admin@123")
        print("  agent     : priya.agent@insurance.com / Agent@123")
        print("  customer  : amit.kumar@example.com / Customer@123")


if __name__ == "__main__":
    seed(reset="--reset" in sys.argv)
