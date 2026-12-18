import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { getOptionalSession } from "@/lib/auth/auth";
import {
  type PageParams,
  pageSearchParams,
} from "@/lib/navigation/page-params";

interface LoginPageProps {
  searchParams: Promise<PageParams>;
}

export default async function Page({ searchParams }: Readonly<LoginPageProps>) {
  const session = await getOptionalSession();
  const pendingApproval = pageSearchParams(await searchParams).get(
    "pendingApproval",
  );

  if (session) {
    redirect("/");
  }

  return <LoginForm showPendingApprovalNotice={pendingApproval === "1"} />;
}
