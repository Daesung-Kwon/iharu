import { useEffect } from 'react';
import { bindUiPreview } from './bindUiPreview';

/** Mount once in dev so launch args and iharu://ui can reach the UI states. */
export default function UiPreviewBridge() {
  useEffect(() => bindUiPreview(), []);
  return null;
}
