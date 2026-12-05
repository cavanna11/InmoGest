export const NOTICE_REASONS: Record<string, string> = {
  by_user: 'Lo cancelaste',
  disabled: 'Se desactivaron los avisos',
  opt_out: 'El cliente pidió no recibir mensajes',
  property_unavailable: 'La propiedad o la búsqueda dejó de coincidir',
  already_sent: 'Ya se le había enviado',
  account_not_writable: 'La cuenta estaba en solo lectura',
};

/** Texto de ejemplo del aviso; el real lo arma la base (app.promote_auto_notices). */
export const MATCH_NOTICE_EXAMPLE =
  'Hola Marcela, encontramos una propiedad que puede llegar a cumplir con tus expectativas. Si estás de acuerdo, podés verla en este link: (página de la propiedad)\n\nSi no querés recibir más avisos, respondé BAJA.';
