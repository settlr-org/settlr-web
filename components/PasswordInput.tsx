"use client";

import { EyeInvisibleOutlined, EyeOutlined } from "@ant-design/icons";
import { useState, type ComponentProps } from "react";
import a from "./auth.module.css";
import { IconButton, Input } from "./ui";

/** A password field with a show/hide toggle; takes the props Field passes. */
export function PasswordInput(props: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <span className={a.passwordWrap}>
      <Input {...props} type={visible ? "text" : "password"} />
      <IconButton
        label={visible ? "Hide password" : "Show password"}
        icon={visible ? <EyeInvisibleOutlined /> : <EyeOutlined />}
        size="sm"
        className={a.passwordToggle}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
      />
    </span>
  );
}
