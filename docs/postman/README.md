# Postman collection

`TrustBridge254.postman_collection.json` walks through the Gate 2 flow with 41 requests and checks
each response:

1. A landlord registers, confirms email and phone, and signs in.
2. The landlord uploads identity documents, and an administrator approves them.
3. The landlord lists a property with units and a photo, then sends it for review.
4. The administrator publishes it.
5. A visitor finds it in search and opens its page.
6. The landlord signs out, and the old tokens stop working.

It also checks the refusals along the way: a duplicate account, an `admin` sign-up, sign-in before
verification, a wrong password, duplicate unit codes, a submission with no photo, and a landlord
opening an admin queue.

## Run it

1. Start the API with the development outbox, so requests can read one-time codes:

   ```bash
   cd backend
   DEV_OUTBOX=1 RATELIMIT_ENABLED=0 flask run --debug
   ```

   `CLOUDINARY_URL` must be set in `.env`, because the flow uploads photos.

2. Create the administrator named in the environment file, if it doesn't exist yet:

   ```bash
   flask create-admin --name "Local Admin" --email admin@trustbridge254.local \
     --phone 0700000009 --password LocalAdmin2026
   ```

3. Put any JPEG photo under 5 MB at `docs/postman/sample-photo.jpg`. Git ignores it.

4. Run the collection with the Postman app, or from the command line:

   ```bash
   npx newman run docs/postman/TrustBridge254.postman_collection.json \
     -e docs/postman/TrustBridge254.local.postman_environment.json \
     --working-dir docs/postman
   ```

Each run registers a new landlord. If you run it twice within a minute, the administrator's
sign-in code is refused with `429`, because a new code can be requested only once a minute.
Wait a minute and run it again.

Never set `DEV_OUTBOX=1` on a server other people can reach.
