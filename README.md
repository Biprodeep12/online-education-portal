# Online Education Portal (OEP)

Prototype for my Software Engineering (ESC591) mini project. It is a web portal for school students of
Classes 9 to 12, their parents and their teachers: courses, recorded lessons and notes, live classes, timed
tests, a doubt desk, progress reports, fee payment and an admin panel.

Stack: React + Vite for the pages, Node.js + Express for the server, SQLite (the `node:sqlite` module that
ships with Node) for the data. Nothing native has to be compiled.

## Running it

Needs Node.js 22.13 or newer.

```
npm install
npm run dev
```

Then open http://127.0.0.1:5101. `npm run dev` starts one Express server on port 5101 that serves the API
and runs Vite inside it, so changes to the React files show up straight away.

To run the built version instead:

```
npm run build
npm start
```

The database is created in `data/oep.db` with the sample data the first time the server starts.
`npm run seed` wipes it and loads the sample data again. The sample live class starts 5 minutes before the
moment the data is loaded, so run `npm run seed` just before a demo if you want a class to be live.

## Putting it online (Render)

The whole app (API, React build and the SQLite file) runs as one Node web service on Render. `render.yaml` holds the settings.

1. On render.com: New > Blueprint, pick this GitHub repo, and accept the settings it reads from `render.yaml`.
2. Wait for the build (`npm ci --include=dev && npm run build`, then `npm start`) and open the `onrender.com` link it gives.

Things to know about the free plan:

- The disk is temporary. The database and uploaded files go back to the sample data after a restart, a redeploy, or when the service wakes up after about 15 minutes with no visitors. The sample logins below always work.
- The first visit after it has been asleep takes 30 to 60 seconds, so open the link a minute before showing it.
- To keep data, add a persistent disk on a paid plan, mount it at `/var/data`, and set `OEP_DB=/var/data/oep.db` and `OEP_UPLOADS=/var/data/uploads`.

## Logins for the demo

All of these people are made up. Riya and Arjun are students, Sudipta is Riya's parent, Rahul teaches Maths
and Ananya teaches Physics.

```
riya@oep.test      riya123
arjun@oep.test     arjun123
sudipta@oep.test   parent123
rahul@oep.test     teach123
ananya@oep.test    teach123
admin@oep.test     admin123
```

## What is real and what is simulated

- The OTP is not sent by SMS. The next screen shows it as a "demo SMS".
- Payments go to a test page called PayDemo that looks like a separate gateway. No money moves.
  Pay now, Simulate failure and Cancel all go through the same callback the real gateway would use.
- A live class opens an outside meeting room link (Jitsi). Joining from the timetable marks attendance.

Everything else (enrolment, lessons, tests and marking, doubts, reports, GST invoices, admin) works on the
real database.

## Tests

```
npm test
```

Runs 46 tests with Node's built-in test runner: the 42 API cases TC01 to TC42 from the test plan and 4 unit
tests. Each run starts the app on a free port with a throwaway database, so `data/oep.db` is not touched.

## Where things are

```
server/
  index.js          starts the server (Vite in dev, dist/ after a build)
  app.js            Express app, sessions, /api routes, uploaded files
  db.js             SQLite schema, sample data, password hashing (scrypt)
  lib.js            role check, class timing, progress report maths
  uploads.js        file uploads with multer (videos, PDF notes, doubt photos)
  routes/           one file per area: auth (FR-1), courses (FR-2), learning (FR-3, FR-4),
                    tests (FR-5), doubts (FR-6, FR-7), payments (FR-8), teacher, admin (FR-9)
src/
  main.jsx, App.jsx page paths
  pages/            React pages for each module
  components/       layout (top menu, page header, form fields, tables), icons
  style.css         the only stylesheet
tests/              node:test suites
```
