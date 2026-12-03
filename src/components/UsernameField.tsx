import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { useServerFn } from "@tanstack/react-start";

import { Input } from "@/components/ui/input";
import { checkUsernameAvailability } from "@/lib/identity.functions";
import { normalizeUsername, usernameValidationMessage } from "@/lib/identity";

type AvailabilityState = {
  message: string;
  status: "idle" | "checking" | "available" | "taken" | "invalid" | "unavailable";
};

type UsernameFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  currentUsername?: string;
};

export function UsernameField({
  id,
  label,
  value,
  onChange,
  disabled = false,
  placeholder = "Choose a username",
  currentUsername = "",
}: UsernameFieldProps): ReactElement {
  const checkAvailability = useServerFn(checkUsernameAvailability);
  const [availability, setAvailability] = useState<AvailabilityState>({
    message: "",
    status: "idle",
  });
  const normalizedValue = normalizeUsername(value);

  useEffect(() => {
    let active = true;
    let timer: number | null = null;
    if (normalizedValue.length === 0) {
      setAvailability({ message: "", status: "idle" });
    } else {
      const validationMessage = usernameValidationMessage(value);
      if (validationMessage !== null) {
        setAvailability({ message: validationMessage, status: "invalid" });
      } else if (normalizedValue === normalizeUsername(currentUsername)) {
        setAvailability({ message: "This is your current username.", status: "available" });
      } else {
        setAvailability({ message: "Checking availability…", status: "checking" });
        timer = window.setTimeout(() => {
          void checkAvailability({ data: { username: normalizedValue } })
            .then((result) => {
              if (active) {
                setAvailability({
                  message: result.message,
                  status: result.available ? "available" : "taken",
                });
              }
              return null;
            })
            .catch(() => {
              if (active) {
                setAvailability({
                  message: "We couldn’t check availability. Try again in a moment.",
                  status: "unavailable",
                });
              }
            });
        }, 350);
      }
    }

    return () => {
      active = false;
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [checkAvailability, currentUsername, normalizedValue, value]);

  const feedbackId = `${id}-feedback`;
  return (
    <div className="username-field">
      <label htmlFor={id}>{label}</label>
      <Input
        id={id}
        type="text"
        autoComplete="username"
        value={value}
        maxLength={24}
        minLength={3}
        spellCheck={false}
        disabled={disabled}
        placeholder={placeholder}
        aria-describedby={feedbackId}
        aria-invalid={availability.status === "invalid" || availability.status === "taken"}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
        required
      />
      <p
        id={feedbackId}
        className={`username-feedback is-${availability.status}`}
        role="status"
        aria-live="polite"
      >
        {availability.message}
      </p>
    </div>
  );
}