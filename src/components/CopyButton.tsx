/**
 * The app's Copy button: `@sudobility/raidr_agent_ui`'s `CopyButton` on this
 * app's clipboard, where a sensitive value is wiped after a minute
 * (`copySensitive`).
 */

import React from 'react';
import {
  CopyButton as UiCopyButton,
  type CopyButtonProps as UiCopyButtonProps,
  type CopyFn,
} from '@sudobility/raidr_agent_ui';
import { copySensitive, copyText } from '@/lib/clipboard';

const copy: CopyFn = (value, sensitive) =>
  sensitive ? copySensitive(value) : copyText(value);

export interface CopyButtonProps
  extends Omit<UiCopyButtonProps, 'copy' | 'ariaLabel'> {
  accessibilityLabel?: string;
  /** Kept for callers; the shared button does not take a test ID. */
  testID?: string;
}

export default function CopyButton({
  accessibilityLabel,
  testID: _testID,
  ...props
}: CopyButtonProps) {
  return (
    <UiCopyButton
      {...props}
      {...(accessibilityLabel ? { ariaLabel: accessibilityLabel } : {})}
      copy={copy}
    />
  );
}
