"use server";

import { headers } from "next/headers";
import { getServerEnv } from "@/env";
import { claimInitialAdminAccess } from "@/features/auth/mutations";
import { getApprovedUserByEmail } from "@/features/auth/queries";
import type {
  AuthRedirectResult,
  AuthRedirectSuccessResult,
} from "@/features/auth/types";
import { getAuth } from "@/lib/auth/auth";
import { checkAuthRateLimit } from "@/lib/auth/rate-limit";
import { deniedSignInStatus } from "@/lib/auth/sign-in-access";
import { LIMITS } from "@/lib/config/limits";
import { consumeUserDailyRateLimit } from "@/lib/rate-limit/user-rate-limit";
import { runValidatedAction } from "@/lib/server/action-runner";
import {
  actionError,
  type MutationResult,
} from "@/lib/server/server-action-errors";
import {
  type LoginForm,
  loginSchema,
  type RequestPasswordResetForm,
  type ResetPasswordForm,
  requestPasswordResetSchema,
  resetPasswordSchema,
  type SignupForm,
  signupSchema,
} from "@/lib/validations/auth";

const passwordResetSuccess = { success: true } as const;

const deniedLoginErrors = {
  pending: "auth.accessPending",
  blocked: "auth.accessBlocked",
} as const;

function createAuthRedirectResult(
  redirectTo: string,
): AuthRedirectSuccessResult {
  return {
    success: true,
    data: {
      redirectTo,
    },
  };
}

export const loginAction = async (
  data: LoginForm,
): Promise<AuthRedirectResult> => {
  return runValidatedAction(
    "auth.loginAction",
    loginSchema,
    data,
    "auth.invalidInput",
    async (parsedData) => {
      const rateLimit = await checkAuthRateLimit(parsedData.email);
      if (rateLimit.limited) {
        return actionError("auth.rateLimited");
      }

      try {
        await getAuth().api.signInEmail({
          body: {
            email: parsedData.email,
            password: parsedData.password,
          },
        });
      } catch (error) {
        const denied = deniedSignInStatus(error);
        return actionError(
          denied ? deniedLoginErrors[denied] : "auth.loginFailed",
        );
      }

      return createAuthRedirectResult("/");
    },
  );
};

export const signUpAction = async (
  data: SignupForm,
): Promise<AuthRedirectResult> => {
  return runValidatedAction(
    "auth.signUpAction",
    signupSchema,
    data,
    "auth.invalidInput",
    async (parsedData) => {
      const rateLimit = await checkAuthRateLimit(parsedData.email);
      if (rateLimit.limited) {
        return actionError("auth.rateLimited");
      }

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

        return createAuthRedirectResult("/");
      }

      return createAuthRedirectResult("/login?pendingApproval=1");
    },
  );
};

export const requestPasswordResetAction = async (
  data: RequestPasswordResetForm,
): Promise<MutationResult> => {
  return runValidatedAction(
    "auth.requestPasswordResetAction",
    requestPasswordResetSchema,
    data,
    "auth.invalidInput",
    async (parsedData) => {
      const approvedUser = await getApprovedUserByEmail(parsedData.email);
      if (!approvedUser) {
        return passwordResetSuccess;
      }

      const rateLimit = await consumeUserDailyRateLimit({
        prefix: LIMITS.passwordResetRateLimitPrefix,
        userId: approvedUser.id,
        limit: LIMITS.passwordResetRateLimitPerDay,
      });

      if (rateLimit.limited) {
        return actionError("auth.rateLimited");
      }

      try {
        const appUrl = getServerEnv().BETTER_AUTH_URL.replace(/\/$/, "");
        await getAuth().api.requestPasswordReset({
          body: {
            email: approvedUser.email,
            redirectTo: `${appUrl}/reset-password`,
          },
        });
      } catch {
        return actionError("auth.passwordResetRequestFailed");
      }

      return passwordResetSuccess;
    },
  );
};

export const resetPasswordAction = async (
  data: ResetPasswordForm,
): Promise<MutationResult> => {
  return runValidatedAction(
    "auth.resetPasswordAction",
    resetPasswordSchema,
    data,
    "auth.invalidInput",
    async (parsedData) => {
      try {
        await getAuth().api.resetPassword({
          body: {
            token: parsedData.token,
            newPassword: parsedData.password,
          },
        });
      } catch {
        return actionError("auth.passwordResetFailed");
      }

      return passwordResetSuccess;
    },
  );
};

export const logoutAction = async () => {
  await getAuth().api.signOut({
    headers: await headers(),
  });

  return { success: true } as const;
};
