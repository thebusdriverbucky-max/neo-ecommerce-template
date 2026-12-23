"use client";

import { forwardRef, type ComponentPropsWithoutRef } from "react";
import NextLink from "next/link";

/**
 * next/link without background prefetching. Pages are rendered per request and
 * have no loading.tsx, so prefetching a visible link makes the server do its
 * routing and session work and returns an empty response. With product cards,
 * menu and footer that was 23 requests and three quarters of the server CPU of
 * one home page view. Pass `prefetch` on a link whose page can be prefetched.
 */
const Link = forwardRef<HTMLAnchorElement, ComponentPropsWithoutRef<typeof NextLink>>(function Link(props, ref) {
  return <NextLink ref={ref} prefetch={false} {...props} />;
});

export default Link;
