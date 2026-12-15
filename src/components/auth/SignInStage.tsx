import { AccessFrame } from "./AccessFrame";
export function SignInStage({ children }: { children: React.ReactNode }) {
  return <AccessFrame login>{children}</AccessFrame>;
}
