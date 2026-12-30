import 'dart:async';

import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';

import 'customer_providers.dart';

/// Online payment through the website's existing Razorpay integration:
///
/// 1. The server creates an order for exactly what the database says is due.
/// 2. Razorpay Checkout opens on the phone with that order (public key id only).
/// 3. The server verifies the signature with the secret and asks Razorpay for the payment,
///    then records it. A payment Razorpay finishes later is recorded by the website's webhook.
///
/// A booking that is already paid is refused by the server (`PAYMENT_NOT_DUE`), so paying twice is not possible.
class PaymentFlow {
  PaymentFlow._(this._ref);
  final WidgetRef _ref;

  static PaymentFlow of(WidgetRef ref) => PaymentFlow._(ref);

  /// Returns true when the payment was verified and recorded.
  Future<bool> pay(BuildContext context, String bookingId) async {
    final api = _ref.read(paymentApiProvider);
    late final CheckoutDetails checkout;
    try {
      checkout = await api.start(bookingId);
    } catch (e) {
      if (context.mounted) showMessage(context, AppFailure.from(e).message, error: true);
      return false;
    }

    final outcome = Completer<_Outcome>();
    final razorpay = Razorpay();
    razorpay.on(Razorpay.EVENT_PAYMENT_SUCCESS, (PaymentSuccessResponse r) {
      if (!outcome.isCompleted) outcome.complete(_Outcome.success(r));
    });
    razorpay.on(Razorpay.EVENT_PAYMENT_ERROR, (PaymentFailureResponse r) {
      if (!outcome.isCompleted) outcome.complete(_Outcome.failure(r));
    });
    razorpay.on(Razorpay.EVENT_EXTERNAL_WALLET, (ExternalWalletResponse r) {
      // The wallet app finishes the payment; the webhook records it.
      if (!outcome.isCompleted) outcome.complete(const _Outcome.pending());
    });

    try {
      razorpay.open({
        'key': checkout.key,
        'order_id': checkout.orderId,
        'amount': checkout.amountPaise,
        'currency': 'INR',
        'name': 'Kalai Travels',
        'description': checkout.description,
        'prefill': {'name': checkout.name, 'email': checkout.email, 'contact': checkout.contact},
        'theme': {'color': '#6D3BE6'},
        'retry': {'enabled': true, 'max_count': 2},
      });
      final result = await outcome.future;
      if (!context.mounted) return false;
      return await _finish(context, api, checkout.orderId, result);
    } catch (e) {
      if (context.mounted) showMessage(context, AppFailure.from(e).message, error: true);
      return false;
    } finally {
      razorpay.clear();
      _ref.invalidate(bookingDetailsProvider(bookingId));
      _ref.invalidate(myBookingsProvider);
    }
  }

  Future<bool> _finish(BuildContext context, PaymentApi api, String orderId, _Outcome result) async {
    switch (result.kind) {
      case _Kind.success:
        final r = result.success!;
        await api.confirm(orderId: r.orderId ?? orderId, paymentId: r.paymentId ?? '', signature: r.signature ?? '');
        if (context.mounted) showMessage(context, 'Payment successful. Thank you!');
        return true;
      case _Kind.failure:
        final r = result.failure!;
        if (r.code == Razorpay.PAYMENT_CANCELLED) {
          if (context.mounted) showMessage(context, AppFailure.messages['PAYMENT_CANCELLED']!);
          return false;
        }
        final paymentId = (r.error?['metadata'] as Map?)?['payment_id'] as String?;
        if (paymentId != null) {
          // Recorded only if Razorpay agrees that it failed.
          await api.reportFailure(orderId: orderId, paymentId: paymentId).catchError((_) {});
        }
        if (context.mounted) showMessage(context, AppFailure.messages['PAYMENT_FAILED']!, error: true);
        return false;
      case _Kind.pending:
        if (context.mounted) showMessage(context, AppFailure.messages['PAYMENT_PENDING']!);
        return false;
    }
  }
}

enum _Kind { success, failure, pending }

class _Outcome {
  const _Outcome._(this.kind, {this.success, this.failure});
  const _Outcome.success(PaymentSuccessResponse r) : this._(_Kind.success, success: r);
  const _Outcome.failure(PaymentFailureResponse r) : this._(_Kind.failure, failure: r);
  const _Outcome.pending() : this._(_Kind.pending);

  final _Kind kind;
  final PaymentSuccessResponse? success;
  final PaymentFailureResponse? failure;
}
