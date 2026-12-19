"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getResumeHrefForUser } from "@/app/(app)/resume-href";
import { claimInitialAdminAccess } from "@/features/auth/mutations";
import { getAuth } from "@/lib/auth/auth";
import { deniedSignInStatus } from "@/lib/auth/sign-in-access";
import { runCatchingActionFailure } from "@/lib/server/action-failure";
import { runValidatedAction } from "@/lib/server/action-runner";
import {
  type ActionErrorResult,
  actionError,
} from "@/lib/server/server-action-errors";
import {
  type LoginForm,
  loginSchema,
  type SignupForm,
  signupSchema,
} from "@/lib/validations/auth";

const deniedLoginErrors = {
  pending: "auth.accessPending",
  blocked: "auth.accessBlocked",
} as const;

export const loginAction = async (
  data: LoginForm,
): Promise<ActionErrorResult> => {
  return runValidatedAction(
    "auth.loginAction",
    loginSchema,
    data,
    "auth.invalidInput",
    async (parsedData) => {
      let userId: string;
      try {
        const result = await getAuth().api.signInEmail({
          body: {
            email: parsedData.email,
            password: parsedData.password,
          },
        });
        userId = result.user.id;
      } catch (error) {
        const denied = deniedSignInStatus(error);
        return actionError(
          denied ? deniedLoginErrors[denied] : "auth.loginFailed",
        );
      }

      // Redirecting from the action skips re-rendering the departing route
      // after the session cookie changes, avoiding aborted Flight streams.
      const resumeHref = await getResumeHrefForUser(userId).catch(
        () => undefined,
      );
      redirect(resumeHref ?? "/home");
    },
  );
};

export const signUpAction = async (
  data: SignupForm,
): Promise<ActionErrorResult> => {
  return runValidatedAction(
    "auth.signUpAction",
    signupSchema,
    data,
    "auth.invalidInput",
    async (parsedData) => {
      let createdUserId: string;
      try {
        const result = await getAuth().api.signUpEmail({
          body: {
            email: parsedData.email,
            password: parsedData.password,
            name: parsedData.name,
          },
        });
        // For a taken email this id is made up and matches no user.
        createdUserId = result.user.id;
      } catch {
        return actionError("auth.signupFailed");
      }

      const isInitialAdmin = await claimInitialAdminAccess(createdUserId);

      if (isInitialAdmin) {
        try {
          await getAuth().api.signInEmail({
            body: {
              email: parsedData.email,
              password: parsedData.password,
            },
          });
        } catch {
          return actionError("auth.signupFailed");
        }

        redirect("/home");
      }

      redirect("/login?pendingApproval=1");
    },
  );
};

export const logoutAction = async (): Promise<ActionErrorResult> => {
  return runCatchingActionFailure("auth.logoutAction", async () => {
    await getAuth().api.signOut({
      headers: await headers(),
    });

    redirect("/login");
  });
};
