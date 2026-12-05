/**
 * Official websites used to look up logos from a logo service. Seed values
 * only: they are copied into securities.website on first run and edited from
 * /admin/logos after that. Left out where the official domain is uncertain —
 * those companies show their initials until a logo is uploaded.
 */
export const SEED_WEBSITES: Record<string, string> = {
  // Egyptian Exchange
  "EGX:COMI": "cibeg.com", "EGX:HRHO": "efghldg.com", "EGX:TMGH": "talaatmoustafa.com", "EGX:EAST": "easternegypt.com",
  "EGX:SWDY": "elsewedyelectric.com", "EGX:ETEL": "te.eg", "EGX:EFIH": "efinance.com.eg", "EGX:FWRY": "fawry.com",
  "EGX:ORAS": "orascom.com", "EGX:ESRS": "ezzsteel.com", "EGX:AMOC": "amoc.com.eg", "EGX:PHDC": "palmhillsdevelopments.com",
  "EGX:ADIB": "adib.eg", "EGX:EKHO": "ekholding.com", "EGX:JUFO": "juhayna.com", "EGX:ISPH": "ibnsina-pharma.com",
  "EGX:SKPC": "sidpec.com", "EGX:CLHO": "cleopatrahospitals.com", "EGX:MASR": "madinetmasr.com", "EGX:EMFD": "emaarmisr.com",
  "EGX:CCAP": "qalaaholdings.com", "EGX:OCDI": "sodic.com", "EGX:EFID": "edita.com.eg", "EGX:CIEB": "ca-egypt.com",
  "EGX:FAIT": "faisalbank.com.eg", "EGX:SAUD": "albaraka-bank.com.eg", "EGX:CANA": "scbank.com.eg", "EGX:EXPA": "ebe.com.eg",
  "EGX:RAYA": "rayacorp.com", "EGX:PHAR": "eipico.com.eg",
  // Gulf
  "TASI:2222": "aramco.com", "TASI:1120": "alrajhibank.com.sa", "TASI:1180": "alahli.com", "TASI:2010": "sabic.com",
  "TASI:7010": "stc.com.sa", "TASI:1211": "maaden.com.sa", "ADX:FAB": "bankfab.com", "ADX:IHC": "ihcuae.com",
  "ADX:ADNOCGAS": "adnocgas.ae", "ADX:ALDAR": "aldar.com", "DFM:EMAAR": "emaar.com", "DFM:ENBD": "emiratesnbd.com",
  "DFM:DEWA": "dewa.gov.ae", "DFM:SALIK": "salik.ae", "QSE:QNBK": "qnb.com", "QSE:IQCD": "iq.com.qa",
  "QSE:QIBK": "qib.com.qa", "QSE:ORDS": "ooredoo.com", "BK:NBK": "nbk.com", "BK:KFH": "kfh.com", "BK:ZAIN": "zain.com",
  "BK:AGLTY": "agility.com", "BHB:ALBH": "albasmelter.com", "BHB:NBB": "nbbonline.com", "BHB:BATELCO": "batelco.com",
  "MSX:BKMB": "bankmuscat.com", "MSX:OTEL": "omantel.om",
};
