// -----------------------------------------------------------------------------
// The messages the user reads: connection status, action answers. Each is a
// `{ en, fr, de, es }` object (see src/i18n.js).
// -----------------------------------------------------------------------------

import { localize, pick } from './i18n.js';

/** Why the HomePilot cannot be used, in words the user can act on. */
export function connectionErrorMessage(error) {
  const code = error?.code;
  if (code === 'NO_HOST') {
    return localize((l) =>
      pick(l, {
        en: 'Enter the address of your HomePilot in the configuration.',
        fr: "Saisissez l'adresse de votre HomePilot dans la configuration.",
        de: 'Gib die Adresse deines HomePilot in der Konfiguration ein.',
        es: 'Introduzca la dirección de su HomePilot en la configuración.',
      }),
    );
  }
  if (code === 'BAD_HOST') {
    return localize((l) =>
      pick(l, {
        en: 'The HomePilot address is not valid: type its IP address, e.g. 192.168.1.20.',
        fr: "L'adresse du HomePilot n'est pas valide : saisissez son adresse IP, ex. 192.168.1.20.",
        de: 'Die HomePilot-Adresse ist ungültig: gib ihre IP-Adresse ein, z. B. 192.168.1.20.',
        es: 'La dirección del HomePilot no es válida: escriba su dirección IP, p. ej. 192.168.1.20.',
      }),
    );
  }
  if (code === 'PASSWORD_REQUIRED') {
    return localize((l) =>
      pick(l, {
        en: 'Your HomePilot is protected by a password: enter it in the configuration.',
        fr: 'Votre HomePilot est protégé par un mot de passe : saisissez-le dans la configuration.',
        de: 'Dein HomePilot ist durch ein Passwort geschützt: gib es in der Konfiguration ein.',
        es: 'Su HomePilot está protegido con contraseña: introdúzcala en la configuración.',
      }),
    );
  }
  if (code === 'BAD_PASSWORD') {
    return localize((l) =>
      pick(l, {
        en: 'The HomePilot refused the password: check it in the configuration.',
        fr: 'Le HomePilot a refusé le mot de passe : vérifiez-le dans la configuration.',
        de: 'Der HomePilot hat das Passwort abgelehnt: prüfe es in der Konfiguration.',
        es: 'El HomePilot rechazó la contraseña: compruébela en la configuración.',
      }),
    );
  }
  if (code === 'NOT_HOMEPILOT') {
    return localize((l) =>
      pick(l, {
        en: 'This address answers, but not like a HomePilot: check the IP address.',
        fr: "Cette adresse répond, mais pas comme un HomePilot : vérifiez l'adresse IP.",
        de: 'Diese Adresse antwortet, aber nicht wie ein HomePilot: prüfe die IP-Adresse.',
        es: 'Esta dirección responde, pero no como un HomePilot: compruebe la dirección IP.',
      }),
    );
  }
  return localize((l) =>
    pick(l, {
      en: 'The HomePilot cannot be reached: check its address and that it is on the same network.',
      fr: 'Le HomePilot est injoignable : vérifiez son adresse et qu’il est sur le même réseau.',
      de: 'Der HomePilot ist nicht erreichbar: prüfe seine Adresse und ob er im selben Netzwerk ist.',
      es: 'No se puede acceder al HomePilot: compruebe su dirección y que esté en la misma red.',
    }),
  );
}
