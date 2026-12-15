import { AccessFrame } from "./AccessFrame";
export function SignUpStage({ children }: { children: React.ReactNode }) {
  return (
    <AccessFrame login create>
      {children}
    </AccessFrame>
  );
}
