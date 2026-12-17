import { test as setup } from "@playwright/test";
import { seedAuthStates } from "./global-setup";

setup("seed Better Auth storageState for all personas", async ({ baseURL }) => {
  await seedAuthStates(baseURL);
});
