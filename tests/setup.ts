import { seed } from "../scripts/seed";
export default async function () {
  await seed(process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5433/twiggy_test");
}
