/// Shared code for the Kalai Travels apps: Supabase setup, authentication, models,
/// repositories over the existing database functions, error handling and the design system.
library;

export 'package:flutter_riverpod/flutter_riverpod.dart';
export 'package:supabase_flutter/supabase_flutter.dart' show AuthChangeEvent, AuthState, SupabaseClient;

export 'src/config/app_config.dart';
export 'src/models/business_models.dart';
export 'src/models/enums.dart';
export 'src/models/models.dart';
export 'src/models/ops_models.dart';
export 'src/providers.dart';
export 'src/repositories/business_repositories.dart';
export 'src/repositories/public_content.dart';
export 'src/repositories/repositories.dart';
export 'src/services/auth_service.dart';
export 'src/services/phone_alerts.dart';
export 'src/ui/animations.dart';
export 'src/ui/glass.dart';
export 'src/ui/logo.dart';
export 'src/ui/responsive.dart';
export 'src/ui/theme.dart';
export 'src/ui/theme_mode.dart';
export 'src/ui/widgets.dart';
export 'src/utils/app_failure.dart';
export 'src/utils/construction_message.dart';
export 'src/utils/formatters.dart';
export 'src/utils/json.dart';
export 'src/utils/polyline.dart';
