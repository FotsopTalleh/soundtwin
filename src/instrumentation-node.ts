import { appUrl, authSecret } from "./lib/env";
import { startBackgroundWorker } from "./lib/mail";

// Fail fast on missing production config instead of failing on the first request.
authSecret();
appUrl();
startBackgroundWorker();
