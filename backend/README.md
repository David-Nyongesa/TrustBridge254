# TrustBridge254 — Backend (Flask API)

## You need

- Python 3.12
- PostgreSQL 16 running on your computer

## Set up (first time)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        
pip install -r requirements.txt
cp .env.example .env            
```

Create the database user and two databases (once per computer):

```bash
psql -U postgres -c "CREATE USER trustbridge WITH PASSWORD 'trustbridge' CREATEDB;"
psql -U postgres -c "CREATE DATABASE trustbridge_dev OWNER trustbridge;"
psql -U postgres -c "CREATE DATABASE trustbridge_test OWNER trustbridge;"
```

Create the tables (this also loads the 47 counties and the starting commission and tax rates):

```bash
flask db upgrade
```

## Run

```bash
flask run
```

- Health check: http://localhost:5000/api/health
- Swagger docs: http://localhost:5000/api/docs

## Test

```bash
pytest                 # tests + coverage (fails below 60%)
ruff check .           # lint
ruff format .          # format the code
```

## Database

23 tables; the diagram and the rules PostgreSQL enforces are in [../docs/ERD.md](../docs/ERD.md).
Users use "proxy models": one `users` table and one Python class per role
(`Admin`, `Landlord`, `VehicleOwner`, `Agent`, `Renter`) in `app/models/user.py`.

## Changed a model?

```bash
flask db migrate -m "describe the change"
flask db upgrade
flask db check         
```
