import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  beginDateToastDelivery,
  cancelDateToastDelivery,
  dateToastCloseEvents,
  dateToastEffectShouldArm,
  dateToastShouldDropOnReopen,
  deliverDateToast,
  playDateToastClose,
  type DateToastDelivery,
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

  it('shows no toast when the sheet reopens within the close delay and then closes', () => {
    let open = true;
    let pending = true;
    let delivery = beginDateToastDelivery();
    let shows = 0;
    const tryShow = () => {
      const next = deliverDateToast(delivery);
      delivery = next.delivery;
      if (!next.show) return;
      pending = false;
      shows += 1;
    };

    open = false;
    assert.equal(dateToastEffectShouldArm({ wasOpen: true, isOpen: open, pending }), true);

    open = true;
    assert.equal(dateToastShouldDropOnReopen({ wasOpen: false, isOpen: open, pending }), true);
    pending = false;
    delivery = cancelDateToastDelivery();
    tryShow();
    assert.equal(shows, 0);

    open = false;
    assert.equal(dateToastEffectShouldArm({ wasOpen: true, isOpen: open, pending }), false);
    tryShow();
    assert.equal(shows, 0);
    assert.equal(delivery.pending, false);
    assert.equal(delivery.consumed, true);
  });
});
