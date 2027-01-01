import { getFarazSmsConfig, isOtpDevModeEnabled } from '../core/config.ts';

export interface SendOtpSmsResult {
  ok: boolean;
  configured: boolean;
  devLogged?: boolean;
  message: string;
}

export async function sendFarazOtpSms(
  phone: string,
  otpCode: string
): Promise<SendOtpSmsResult> {
  const cfg = getFarazSmsConfig();

  if (!cfg.apiKey || !cfg.patternCode) {
    if (isOtpDevModeEnabled()) {
      console.log(`[OTP_DEV_MODE] OTP for ${phone}: ${otpCode}`);
      return {
        ok: true,
        configured: false,
        devLogged: true,
        message: 'کد تایید در حالت توسعه روی سرور ثبت شد.',
      };
    }
    return {
      ok: false,
      configured: false,
      message: 'تنظیمات پنل پیامک (FARAZ_API_KEY و FARAZ_PATTERN_CODE) هنوز روی سرور ثبت نشده است.',
    };
  }

  try {
    const res = await fetch('https://api.iranpayamak.com/ws/v1/sms/pattern', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Api-Key': cfg.apiKey,
      },
      body: JSON.stringify({
        code: cfg.patternCode,
        attributes: {
          [cfg.patternVar]: otpCode,
        },
        recipient: phone,
        line_number: cfg.originator,
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        message: 'خطا در ارسال پیامک کد تایید. لطفاً چند لحظه دیگر دوباره تلاش کنید.',
      };
    }

    return {
      ok: true,
      configured: true,
      message: 'کد تایید پیامکی ارسال شد.',
    };
  } catch {
    return {
      ok: false,
      configured: true,
      message: 'ارتباط با سرویس پیامک برقرار نشد. لطفاً دوباره تلاش کنید.',
    };
  }
}
