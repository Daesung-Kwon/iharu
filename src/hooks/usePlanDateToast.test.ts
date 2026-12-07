import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  beginDateToastDelivery,
  dateToastCloseEvents,
  dateToastEffectShouldArm,
  deliverDateToast,
  playDateToastClose,
} from '../utils/planDateToast';

describe('date-change toast after the sheet closes', () => {
  it('shows on Android from the close effect alone, with no onDismiss', () => {
    assert.deepEqual(dateToastCloseEvents('android'), ['effect']);
    assert.equal(dateToastEffectShouldArm({ wasOpen: true, isOpen: false, pending: true }), true);
    assert.equal(dateToastEffectShouldArm({ wasOpen: true, isOpen: false, pending: false }), false);
    assert.equal(dateToastEffectShouldArm({ wasOpen: false, isOpen: false, pending: true }), false);

    let delivery = beginDateToastDelivery();
    const shown = deliverDateToast(delivery);
    delivery = shown.delivery;
    assert.equal(shown.show, true);
    assert.equal(deliverDateToast(delivery).show, false);
    assert.equal(playDateToastClose('android'), 1);
  });

  it('shows exactly once on iOS when onDismiss and the effect both run', () => {
    assert.deepEqual(dateToastCloseEvents('ios'), ['dismiss', 'effect']);
    assert.equal(playDateToastClose('ios', ['dismiss', 'effect']), 1);
    assert.equal(playDateToastClose('ios', ['effect', 'dismiss']), 1);

    let delivery = beginDateToastDelivery();
    const dismiss = deliverDateToast(delivery);
    assert.equal(dismiss.show, true);
    const effect = deliverDateToast(dismiss.delivery);
    assert.equal(effect.show, false);
    assert.equal(effect.delivery.consumed, true);
  });
});
