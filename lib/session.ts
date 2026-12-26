import { cookies } from "next/headers";
import { SESSION_COOKIE, userForToken } from "./auth";

export const currentUser = async () => userForToken((await cookies()).get(SESSION_COOKIE)?.value);
