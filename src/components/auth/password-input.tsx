import { Eye, EyeOff, Lock } from "lucide-react";
import { type ComponentProps, type KeyboardEvent, useState } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";

type PasswordInputProps = Omit<ComponentProps<"input">, "type"> & {
  onCapsLockChange?: (on: boolean) => void;
};

export function PasswordInput({ onCapsLockChange, onKeyUp, onBlur, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  const trackCapsLock = (event: KeyboardEvent<HTMLInputElement>) => {
    onCapsLockChange?.(event.getModifierState("CapsLock"));
  };

  return (
    <InputGroup className="h-11 rounded-xl bg-surface">
      <InputGroupAddon>
        <Lock />
      </InputGroupAddon>
      <InputGroupInput
        {...props}
        type={visible ? "text" : "password"}
        className="text-base md:text-sm"
        onKeyUp={(event) => {
          trackCapsLock(event);
          onKeyUp?.(event);
        }}
        onKeyDown={trackCapsLock}
        onBlur={(event) => {
          onCapsLockChange?.(false);
          onBlur?.(event);
        }}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-sm"
          className="rounded-lg text-muted-foreground"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
