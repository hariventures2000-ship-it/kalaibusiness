import 'package:intl/intl.dart';

/// Indian formatting for money, dates and ages, the same as the website.
class Fmt {
  const Fmt._();

  static final _money = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0);
  static final _money2 = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 2);
  static final _date = DateFormat('EEE, d MMM yyyy');
  static final _time = DateFormat('h:mm a');
  static final _dateTime = DateFormat('d MMM, h:mm a');
  static final _compact = NumberFormat.compactCurrency(locale: 'en_IN', symbol: '₹');

  static String money(num? value) {
    if (value == null) return '—';
    return value % 1 == 0 ? _money.format(value) : _money2.format(value);
  }

  static String compactMoney(num? value) => value == null ? '—' : _compact.format(value);
  static String date(DateTime? value) => value == null ? '—' : _date.format(value);
  static String time(DateTime? value) => value == null ? '—' : _time.format(value);
  static String dateTime(DateTime? value) => value == null ? '—' : _dateTime.format(value);

  /// "just now", "45 s ago", "3 min ago", "2 h ago".
  static String ago(DateTime? value, {DateTime? now}) {
    if (value == null) return 'never';
    final seconds = (now ?? DateTime.now()).difference(value).inSeconds;
    if (seconds < 10) return 'just now';
    if (seconds < 60) return '$seconds s ago';
    if (seconds < 3600) return '${seconds ~/ 60} min ago';
    if (seconds < 86400) return '${seconds ~/ 3600} h ago';
    return dateTime(value);
  }

  static String distance(num? metres) {
    if (metres == null) return '—';
    return metres < 1000 ? '${metres.round()} m' : '${(metres / 1000).toStringAsFixed(1)} km';
  }

  static String titleCase(String value) =>
      value.split('_').where((w) => w.isNotEmpty).map((w) => w[0].toUpperCase() + w.substring(1)).join(' ');
}
