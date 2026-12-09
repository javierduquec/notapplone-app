/**
 * Utilidades para verificación local de documentos oficiales (Tarjetas de Propiedad & Cédulas)
 * Funciona 100% en el dispositivo sin suscripciones a APIs externas.
 */

/**
 * Normaliza una placa o identificador eliminando guiones, espacios y convirtiendo a mayúsculas
 * Ejemplo: "kls-89d" -> "KLS89D"
 */
export function normalizeIdentifier(val: string): string {
  return (val || '').replace(/[\s\-_.]/g, '').toUpperCase().trim();
}

/**
 * Expresión regular para placas colombianas y latinoamericanas estándar:
 * - Carros Colombia: 3 letras y 3 números (ej. KLS89D o KLS890)
 * - Motos Colombia: 3 letras, 2 números y 1 letra (ej. ABC12D)
 * - Antiguas / Internacionales: 3 letras y 4 números o combinaciones de 6-7 caracteres alfanuméricos
 */
const PLATE_REGEX = /\b[A-Z]{3}[0-9]{2}[0-9A-Z]\b|\b[A-Z]{3}[0-9]{3}\b/g;

/**
 * Extrae posibles placas vehiculares desde el texto plano o URL de un código QR / código de barras
 */
export function extractPlateFromText(rawText: string): string | null {
  if (!rawText) return null;
  const upper = rawText.toUpperCase();

  // 1. Si el QR contiene parámetros de URL tipo "placa=KLS89D" o "matricula=KLS89D"
  const urlParamMatch = upper.match(/(?:PLACA|MATRICULA|PLATE|VEHICULO)=([A-Z0-9]{5,8})/);
  if (urlParamMatch && urlParamMatch[1]) {
    return normalizeIdentifier(urlParamMatch[1]);
  }

  // 2. Búsqueda por patrón de placa vehicular estándar
  const matches = upper.match(PLATE_REGEX);
  if (matches && matches.length > 0) {
    return normalizeIdentifier(matches[0]);
  }

  return null;
}

/**
 * Extrae el número de cédula o documento de identidad desde un código de barras PDF417 colombiano
 */
export function extractCedulaFromPdf417(rawText: string): string | null {
  if (!rawText) return null;

  // En el estándar PDF417 de la Registraduría Nacional de Colombia:
  // Los números de cédula suelen venir en los primeros bloques numéricos de 6 a 10 dígitos.
  const numericSequences = rawText.match(/\b\d{6,10}\b/g);
  if (numericSequences && numericSequences.length > 0) {
    return numericSequences[0];
  }

  return null;
}

export interface VerificationResult {
  matches: boolean;
  extractedCode?: string;
  codeType: string;
  summary: string;
}

/**
 * Compara los datos escaneados en vivo del documento físico contra lo registrado por el usuario
 */
export function verifyDocumentMatch(
  scannedData: string,
  codeType: string,
  expectedIdentifier: string
): VerificationResult {
  const normExpected = normalizeIdentifier(expectedIdentifier);

  if (!normExpected) {
    return {
      matches: false,
      codeType,
      summary: 'Ingresa primero la placa o número de identificación en el formulario para validar.',
    };
  }

  const normScanned = normalizeIdentifier(scannedData);

  // 1. Comprobación directa (si el QR contenía exactamente la placa o número)
  if (normScanned === normExpected || normScanned.includes(normExpected)) {
    return {
      matches: true,
      extractedCode: normExpected,
      codeType,
      summary: `Placa física "${normExpected}" validada con éxito en el documento oficial.`,
    };
  }

  // 2. Extracción inteligente de placa vehicular
  const extractedPlate = extractPlateFromText(scannedData);
  if (extractedPlate) {
    if (extractedPlate === normExpected) {
      return {
        matches: true,
        extractedCode: extractedPlate,
        codeType,
        summary: `Placa vehicular "${extractedPlate}" certificada en el documento oficial.`,
      };
    } else {
      return {
        matches: false,
        extractedCode: extractedPlate,
        codeType,
        summary: `Discrepancia: El documento físico corresponde a la placa "${extractedPlate}", pero ingresaste "${normExpected}".`,
      };
    }
  }

  // 3. Extracción de Cédula (PDF417)
  const extractedCedula = extractCedulaFromPdf417(scannedData);
  if (extractedCedula) {
    if (extractedCedula === normExpected) {
      return {
        matches: true,
        extractedCode: extractedCedula,
        codeType,
        summary: `Cédula física de ciudadanía #${extractedCedula} verificada con éxito.`,
      };
    } else {
      return {
        matches: false,
        extractedCode: extractedCedula,
        codeType,
        summary: `Discrepancia: La cédula física leída es #${extractedCedula}, distinta a "${normExpected}".`,
      };
    }
  }

  // Si no se pudo asociar automáticamente
  return {
    matches: false,
    extractedCode: scannedData.slice(0, 20),
    codeType,
    summary: 'No se detectó una coincidencia directa con la placa o cédula indicada.',
  };
}
