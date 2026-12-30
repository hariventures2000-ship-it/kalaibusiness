import 'dart:async';

import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';

import 'eco_providers.dart';

/// Pays a Kalai Eco Plates order with the website's Razorpay integration, exactly as the
/// website's store does:
///
/// 1. The website's server opens a Razorpay order for the order total the database recorded.
/// 2. Razorpay Checkout opens on the phone (public key id only).
/// 3. The server checks the signature with the secret and asks Razorpay for the payment, then
///    records it. A payment finished later is recorded by the website's webhook.
class EcoPayment {
  EcoPayment._(this._ref);
  final WidgetRef _ref;

  static EcoPayment of(WidgetRef ref) => EcoPayment._(ref);

  /// Returns true when the payment was verified and recorded.
  Future<bool> pay(BuildContext context, String orderId) async {
    final repo = _ref.read(ecoRepositoryProvider);
    Json checkout;
    try {
      checkout = await repo.startPayment(orderId);
    } catch (e) {
      if (context.mounted) showMessage(context, AppFailure.from(e).message, error: true);
      return false;
    }
    final razorpayOrder = checkout['orderId'] as String;
    final prefill = asJson(checkout['prefill']);

    final outcome = Completer<Object>();
    final razorpay = Razorpay();
    razorpay.on(Razorpay.EVENT_PAYMENT_SUCCESS, (PaymentSuccessResponse r) {
      if (!outcome.isCompleted) outcome.complete(r);
    });
    razorpay.on(Razorpay.EVENT_PAYMENT_ERROR, (PaymentFailureResponse r) {
      if (!outcome.isCompleted) outcome.complete(r);
    });
    razorpay.on(Razorpay.EVENT_EXTERNAL_WALLET, (ExternalWalletResponse r) {
      // The wallet app finishes the payment; the webhook records it.
      if (!outcome.isCompleted) outcome.complete(r);
    });

    try {
      razorpay.open({
        'key': checkout['key'],
        'order_id': razorpayOrder,
        'amount': checkout['amount'],
        'currency': 'INR',
        'name': 'Kalai Eco Plates',
        'description': checkout['description'],
        'prefill': {'name': prefill['name'], 'email': prefill['email'], 'contact': prefill['contact']},
        'theme': {'color': '#16A34A'},
        'retry': {'enabled': true, 'max_count': 2},
      });
      final result = await outcome.future;
      if (!context.mounted) return false;
      if (result is PaymentSuccessResponse) {
        await repo.confirmPayment(orderId: result.orderId ?? razorpayOrder, paymentId: result.paymentId ?? '', signature: result.signature ?? '');
        if (context.mounted) showMessage(context, 'Payment successful. Thank you!');
        return true;
      }
      if (result is PaymentFailureResponse) {
        if (result.code == Razorpay.PAYMENT_CANCELLED) {
          showMessage(context, AppFailure.messages['PAYMENT_CANCELLED']!);
          return false;
        }
        final paymentId = (result.error?['metadata'] as Map?)?['payment_id'] as String?;
        if (paymentId != null) {
          await repo.reportPaymentFailure(orderId: razorpayOrder, paymentId: paymentId).catchError((_) {});
        }
        if (context.mounted) showMessage(context, AppFailure.messages['PAYMENT_FAILED']!, error: true);
        return false;
      }
      showMessage(context, AppFailure.messages['PAYMENT_PENDING']!);
      return false;
    } catch (e) {
      if (context.mounted) showMessage(context, AppFailure.from(e).message, error: true);
      return false;
    } finally {
      razorpay.clear();
      _ref.invalidate(ecoOrderProvider(orderId));
      _ref.invalidate(myEcoOrdersProvider);
    }
  }
}
