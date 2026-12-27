import Image from "next/image";
import styles from "./foundation.module.css";

const keys = ["302 216 4230", "@3022164230", "300 908 5228", "@3009085228", "@NAK019", "@JQM354"];

export function FoundationPaymentDetails() {
  return <aside className={styles.donationPayment} aria-label="Datos para donar">
    <h3>Datos para donar</h3>
    <div className={styles.donationPaymentBody}>
      <div className={styles.donationQr}>
        <Image src="/images/payments/breb-jesus-gamez.png" alt="QR Bre-B de Jesús Gámez, llave @3022164230" width={380} height={580} unoptimized/>
        <small>Escanea desde tu aplicación bancaria.</small>
      </div>
      <div className={styles.donationKeys}>
        <p>También puedes enviar a estas llaves Bre-B</p>
        <ul>{keys.map(key => <li key={key}>{key}</li>)}</ul>
      </div>
    </div>
    <p className={styles.donationRecipient}>Antes de enviar, verifica que el receptor sea Jesús Gámez o Alison Matute.</p>
  </aside>;
}
