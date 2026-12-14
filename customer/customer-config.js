// Public browser configuration only. Deployment validates the restricted Maps
// key and existing Firebase web-push public key before this file is published.
globalThis.DUTT_CUSTOMER_CONFIG = Object.freeze({
  mapsApiKey: 'AIzaSyDF2D-ORJlvcf-iS5IUcIKrY0yxUc8LkeU',
  vapidKey: 'BNpBlvjB3Mu0DMjhkkfYqNVH9zzR8Z0JtQlQVHq29V2jNFMnTJr5epsT_dseEdFaKw6Ql_edwCXFAPeBA347MBg',
  googlePayWebApproved: false,
  googlePayApprovedOrigin: 'https://dutt.gr',
  vivaGooglePayWebVerified: false,
  hostedGooglePayEnabled: true,
  hostedMacApplePayEnabled: true,
  release: 'customer-pwa-5ef2897c9149570f'
});
