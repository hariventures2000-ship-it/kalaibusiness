import 'dart:async';
import 'dart:io';

import 'package:supabase_flutter/supabase_flutter.dart';

/// One error type for the whole app. [code] is the short code the database raises
/// (for example `TOO_SOON`); [message] is safe to show to the person.
class AppFailure implements Exception {
  const AppFailure(this.code, [String? message]) : _message = message;

  final String code;
  final String? _message;

  String get message => _message ?? messages[code] ?? messages['GENERIC']!;

  bool get isOffline => code == 'OFFLINE';

  /// Turns anything thrown by Supabase, the network or the payment API into an [AppFailure].
  factory AppFailure.from(Object error) {
    if (error is AppFailure) return error;
    if (error is PostgrestException) return AppFailure(_code(error.message));
    if (error is AuthException) return AppFailure.auth(error);
    if (error is SocketException || error is TimeoutException) return const AppFailure('OFFLINE');
    if (error is HttpException) return const AppFailure('OFFLINE');
    final text = error.toString();
    if (text.contains('SocketException') || text.contains('Failed host lookup') || text.contains('ClientException')) {
      return const AppFailure('OFFLINE');
    }
    return const AppFailure('GENERIC');
  }

  factory AppFailure.auth(AuthException error) {
    final text = error.message.toLowerCase();
    if (error.code == 'invalid_credentials' || text.contains('invalid login')) return const AppFailure('INVALID_CREDENTIALS');
    if (error.code == 'email_not_confirmed' || text.contains('not confirmed')) return const AppFailure('EMAIL_NOT_CONFIRMED');
    if (error.code == 'user_already_exists' || text.contains('already registered')) return const AppFailure('ACCOUNT_EXISTS');
    if (error.code == 'weak_password' || text.contains('password should')) return const AppFailure('WEAK_PASSWORD');
    if (error.code == 'over_request_rate_limit' || error.statusCode == '429') return const AppFailure('RATE_LIMITED');
    return AppFailure('AUTH_ERROR', error.message);
  }

  /// Database rules raise short upper-case codes. Anything else stays private.
  static String _code(String message) => RegExp(r'^[A-Z][A-Z_]{3,40}$').hasMatch(message) ? message : 'GENERIC';

  static const messages = <String, String>{
    'GENERIC': 'Something went wrong. Please try again.',
    'OFFLINE': 'No internet connection. Check your network and try again.',
    'NOT_CONFIGURED': 'This app is not set up yet. Supabase settings are missing from the build.',
    'NOT_ALLOWED': 'You are not allowed to do that.',
    'NOT_FOUND': 'We could not find that. It may have been removed.',
    'INVALID_INPUT': 'Some details are not valid. Please check and try again.',
    'INVALID_STATUS': 'This can no longer be changed in its current state.',
    'INVALID_DATES': 'Please check the dates and times.',
    'VEHICLE_UNAVAILABLE': 'That vehicle is not available for these dates.',
    'VEHICLE_UNSUITABLE': 'That vehicle does not suit this trip.',
    'VEHICLE_HAS_BOOKING': 'The vehicle already has a booking at that time.',
    'NOT_ENOUGH_SEATS': 'The vehicle does not have enough seats for everyone.',
    'TRIP_TYPE_UNAVAILABLE': 'This trip type is not available for that vehicle.',
    'PAYMENT_METHOD_UNAVAILABLE': 'That payment method is not available for this booking.',
    'DUPLICATE_BOOKING': 'This booking was already sent.',
    'TOO_SOON': 'The pickup time is too soon. Please choose a later time.',
    'TOO_MANY_BOOKINGS': 'You have too many open bookings. Please wait for one to finish.',
    'TOO_LATE_TO_CANCEL': 'It is too late to cancel online. Please call us.',
    'TOO_EARLY': 'It is too early to start this trip.',
    'REASON_NEEDED': 'Please give a reason.',
    'DRIVER_UNSUITABLE': 'That driver cannot take this trip.',
    'DRIVER_UNAVAILABLE': 'That driver is busy at that time.',
    'LICENCE_NOT_VERIFIED': 'The driver\'s licence is not verified yet.',
    'LICENCE_EXPIRED': 'The driver\'s licence has expired.',
    'LICENCE_NEEDED': 'The driver needs a licence on file.',
    'TRACKING_DISABLED': 'Location sharing is switched off by the owner.',
    'NOT_ON_DUTY': 'Start duty first.',
    'DEVICE_REPLACED': 'Duty was started on another phone. Start duty again on this phone.',
    'TRIP_IN_PROGRESS': 'Finish the trip before ending duty.',
    'RATE_LIMITED': 'Too many attempts. Please wait a few minutes.',
    'PAYMENT_NOT_DUE': 'Nothing is due online for this booking.',
    'PAYMENT_NOT_CONFIGURED': 'Online payment is not available right now.',
    'PAYMENT_PROVIDER_ERROR': 'The payment service did not respond. Please try again.',
    'PAYMENT_NOT_VERIFIED': 'We could not verify this payment. If money left your account, it will be refunded or confirmed shortly.',
    'PAYMENT_FAILED': 'The payment failed. No money was taken.',
    'PAYMENT_PENDING': 'The payment is still being processed. We will update the booking when it completes.',
    'PAYMENT_CANCELLED': 'Payment cancelled.',
    'INVALID_CREDENTIALS': 'Wrong email or password.',
    'EMAIL_NOT_CONFIRMED': 'Please confirm your email address first. Check your inbox.',
    'ACCOUNT_EXISTS': 'An account with this email already exists. Sign in instead.',
    'WEAK_PASSWORD': 'Choose a stronger password (at least 8 characters).',
    'ACCOUNT_DISABLED': 'This account is disabled. Please contact Kalai Travels.',
    'NO_ROLE': 'Your account is not ready yet. Please try again in a moment.',
    'WRONG_APP_DRIVER': 'Driver accounts use the Kalai Travels Driver app.',
    'WRONG_APP_NOT_DRIVER': 'This account is not a driver account yet.',
    'ACCOUNT_IN_USE': 'That account is already a driver or the owner, or this driver already has an account.',
    'EMAIL_NEEDED': "Add the driver's email first.",
    'INVITES_OFF': 'Invitations are not set up on the website server yet.',
    'INVITE_FAILED': 'The invitation could not be sent. Please try again.',
    'LINK_FAILED': 'The account could not be linked. Please try again.',
    'INVALID_EMAIL': 'Enter a valid email address.',
    'INVALID_PHONE': 'Enter a valid phone number.',
    'CANCELLED': 'Cancelled.',
    'GOOGLE_NOT_SET_UP': 'Google sign-in is not set up for this app yet (its Android OAuth client is missing in Google Cloud). Please sign in with email and password.',
    'GOOGLE_FAILED': 'Google sign-in did not finish. Please try again.',
    'SITE_NOT_UPDATED': 'This needs the latest version of the website. Please try again after the website is updated.',
    'SIGN_IN_REQUIRED': 'Please sign in first.',
    'STORE_CLOSED': 'The store is closed for orders right now.',
    'ADDRESS_REQUIRED': 'Choose a delivery address.',
    'CART_EMPTY': 'Your cart is empty.',
    'CART_CHANGED': 'Something in your cart changed. Please check it and try again.',
    'CART_FULL': 'Your cart is full.',
    'NOT_DELIVERABLE': 'We do not deliver to that pincode yet.',
    'COD_UNAVAILABLE': 'Cash on delivery is not available for this order.',
    'UNAVAILABLE': 'That item is no longer available.',
    'OUT_OF_STOCK': 'Not enough stock for that quantity.',
    'BELOW_MINIMUM': 'That is below the minimum order for this pack.',
    'ABOVE_MAXIMUM': 'That is more than the maximum per order.',
    'COUPON_INVALID': 'That coupon code is not valid.',
    'COUPON_EXPIRED': 'That coupon has expired.',
    'COUPON_MIN_ORDER': 'Your order is below this coupon\'s minimum.',
    'COUPON_NOT_APPLICABLE': 'That coupon does not apply to these items.',
    'COUPON_USED_UP': 'That coupon has been used up.',
    'REVIEW_NOT_ALLOWED': 'You can review a product after it has been delivered to you.',
    'QUOTE_EXPIRED': 'This quotation has expired. Please ask for a new one.',
    'CHECK_FIELDS': 'Some details are missing or not valid. Please check the form.',
    'ENQUIRIES_OFF': 'Enquiries cannot be sent right now. Please call us instead.',
    'SEND_FAILED': 'Your message could not be sent. Please try again.',
    'OWNER_DENIED': 'Access denied. This account is not authorized to access the owner dashboard.',
  };

  @override
  String toString() => 'AppFailure($code)';
}
