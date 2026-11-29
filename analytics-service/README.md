# Analytics Service

TypeScript microservice that consumes `ActivityLogged` events from RabbitMQ and stores user/challenge summaries, streaks, and daily trends in DynamoDB.

## Scripts

```bash
npm install
npm run init-db   # Initialize local DynamoDB tables
npm run dev
npm run build
npm test
```

See [`.env.example`](./.env.example) for required environment variables and [Root README](../README.md) for full system setup.
