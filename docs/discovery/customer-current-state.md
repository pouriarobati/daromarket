# Authentication and customer account

Sources: [E028](../../references/current-site/captures/E028.json)/[E029](../../references/current-site/captures/E029.json) account/order gate; [E074](../../references/current-site/captures/E074.json) shared auth markup; [E043](../../references/current-site/captures/E043.json) tracking; E040 wishlist.

**Observed:** anonymous `/my-account/` and `/my-account/orders/` redirect to login views using `login=true&back=home&page=1`. Both sampled chains first point to **HTTP**, then return to HTTPS. No credentials were submitted. This is a transport/redirect finding, not proof of credential exposure in an actual browser.

Shared/auth-page source contains phone-country code (+98), mobile/email, OTP/code, name, password, remember-me, and login/registration controls. It exposes both password and one-time-code affordances, including resend countdown text. The form names suggest a Digits integration; source evidence does not confirm SMS delivery, throttling, password policy, or successful registration.

Registration entry `/my-account/?action=register` and password-recovery `?login=true&type=forgot-password` links are observed on the homepage. No forms were submitted, no account was created, and no OTP was requested.

| Capability | Current-state confidence |
| --- | --- |
| Login/register/OTP/password controls | Observed source and login gate; end-to-end success unknown |
| Session duration, refresh, remember-me, logout | UI affordance partly observed; lifecycle and enforcement unknown |
| Account navigation | Footer exposes account/orders/account-detail labels; private navigation not inspected |
| Addresses/profile/editing | Unknown / Requires Business Confirmation |
| Order history | Orders route exists and is gated; actual list/detail data not inspected |
| Tracking without login | Public form asks order ID and billing email; response authorization and privacy untested |
| Wishlist | Public empty wishlist page and product-card affordances; persistence/auth/merge unknown |

Anonymous populated checkout [C007](../../references/current-site/cart-session/C007.json) exposes billing/shipping contact/address fields, login and account-creation controls. This establishes public form availability, not guest order-placement permission or authenticated address management.

**Recommendation:** customer and staff permissions remain separate, existing identities/history need explicit migration scope, tracking must not leak another customer's information, and recovery/OTP should have safe validation and abuse controls. No existing RBAC or security guarantee is claimed.
