"use client";
import NextLink from "next/link";
import {
  type ComponentProps,
  type FocusEvent,
  type MouseEvent,
  type TouchEvent,
  useState,
} from "react";
import { prefetchRouteData } from "../lib/prefetch";

type Props = ComponentProps<typeof NextLink>;

/**
 * next/link that prefetches on intent instead of on viewport entry.
 *
 * Every page here is dynamic (the root layout forces it) with no loading
 * boundary, so next/link's default prefetch skips them and each click
 * waits for a server round trip, then for the page's own API calls. On
 * hover, focus or touch this (1) switches the link to a full route
 * prefetch and (2) warms the API cache for that page, so the navigation
 * is usually instant by the time the click lands.
 */
export default function Link({
  prefetch,
  onMouseEnter,
  onFocus,
  onTouchStart,
  ...props
}: Props) {
  const [intent, setIntent] = useState(false);
  const href =
    typeof props.href === "string" ? props.href : props.href.pathname;
  const arm = () => {
    if (intent) return;
    setIntent(true);
    if (href) void prefetchRouteData(href);
  };
  return (
    <NextLink
      {...props}
      prefetch={prefetch === false ? false : intent ? true : false}
      onMouseEnter={(e: MouseEvent<HTMLAnchorElement>) => {
        arm();
        onMouseEnter?.(e);
      }}
      onFocus={(e: FocusEvent<HTMLAnchorElement>) => {
        arm();
        onFocus?.(e);
      }}
      onTouchStart={(e: TouchEvent<HTMLAnchorElement>) => {
        arm();
        onTouchStart?.(e);
      }}
    />
  );
}
