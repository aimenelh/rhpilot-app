import { SignUp } from "@clerk/nextjs";
import { SignUpStage } from "@/components/auth/SignUpStage";
import { authFormAppearance } from "@/components/auth/authAppearance";
export const metadata = { title: "Créer mon espace" };
export default function SignUpPage() {
  return (
    <SignUpStage>
      <SignUp signInUrl="/sign-in" forceRedirectUrl="/creating-account" appearance={authFormAppearance} />
    </SignUpStage>
  );
}
