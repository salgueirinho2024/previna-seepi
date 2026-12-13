import { acceptance } from "@/lib/acceptance";
import Link from "next/link";

export const metadata = { title: "Termos de Uso | Previna-se EPI" };

export default function Termos() {
  return (
    <main className="card mx-auto my-6 max-w-3xl space-y-5 p-6 sm:my-12 sm:p-10">
      <h1 className="text-2xl font-bold">Termos de Uso</h1>
      <p>
        O Previna-se EPI registra entregas e permite consultar e extrair fichas
        e relatórios. O responsável pela entrega deve selecionar o colaborador
        correto, registrar os itens e dar a ele acesso para conferir o registro
        e obter cópia.
      </p>
      <section className="space-y-2">
        <h2 className="font-semibold">Confirmação do recebimento</h2>
        <p>Adesão por entrega · {acceptance.version}</p>
        <p>{acceptance.text}</p>
        <p>
          No piloto facial local, o servidor compara o rosto e analisa cinco
          capturas frontais para cada ficha. Esse procedimento experimental não
          certifica presença física. Mantenha supervisão presencial e ofereça a
          opção em papel.
        </p>
        <p>
          Confira os equipamentos, CAs e quantidades. Se houver divergência,
          solicite correção antes de confirmar. O aceite por reconhecimento
          facial ou, onde disponível, PIN individual registra a manifestação de
          vontade vinculada à ficha conferida. Use a ficha impressa e a
          assinatura manuscrita quando preferir. O reconhecimento facial é
          opcional e a assinatura exige um procedimento de confirmação pela via
          selecionada.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Credenciais e integridade</h2>
        <p>
          Confira pessoalmente a ficha antes de abrir a câmera e comunique a
          suspeita de uso indevido ao responsável designado pela empresa. O QR
          permite consultar a integridade do registro eletrônico armazenado. A
          força probatória depende das evidências e das circunstâncias da
          entrega, incluindo a admissão ou aceitação do meio pelas partes nos
          termos do art. 10, § 2º da MP nº 2.200-2/2001.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Responsabilidades</h2>
        <p>
          A empresa administra as credenciais, define os procedimentos de
          comprovação de identidade, controla acesso, retenção e extração de
          relatórios e disponibiliza um canal para correções e direitos dos
          titulares. O cadastro facial é opcional e deve ser supervisionado.
        </p>
      </section>
      <Link className="underline" href="/privacidade">
        Política de Privacidade
      </Link>
    </main>
  );
}
