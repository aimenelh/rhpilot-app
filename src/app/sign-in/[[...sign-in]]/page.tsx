import { SignIn } from "@clerk/nextjs";
import { SignInStage } from "@/components/auth/SignInStage";
import { authFormAppearance } from "@/components/auth/authAppearance";
export const metadata = { title: "Connexion RH" };
export default function SignInPage() {
  return (
    <SignInStage>
      <SignIn signUpUrl="/sign-up" forceRedirectUrl="/entering" appearance={authFormAppearance} />
    </SignInStage>
  );
}
