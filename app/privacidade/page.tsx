import { acceptance } from "@/lib/acceptance";
import Link from "next/link";

export const metadata = { title: "Política de Privacidade | Previna-se EPI" };

export default function Privacidade() {
  return (
    <main className="card mx-auto my-6 max-w-3xl space-y-5 p-6 sm:my-12 sm:p-10">
      <h1 className="text-2xl font-bold">Política de Privacidade</h1>
      <p>Aviso de assinatura · {acceptance.version}</p>
      <p>{acceptance.notice}</p>
      <p>
        O Previna-se EPI registra o fornecimento de equipamentos de proteção
        individual. A empresa responsável pela entrega define a finalidade, as
        bases legais, os prazos e os canais para exercício dos direitos. Peça ao
        RH ou ao encarregado de dados da sua empresa a identificação e o contato
        do controlador.
      </p>
      <section className="space-y-2">
        <h2 className="font-semibold">Dados do registro de entrega</h2>
        <p>
          A ficha pode conter nome, matrícula, empresa, equipamentos, CA,
          quantidade e data de entrega. Na assinatura eletrônica, o sistema
          registra a declaração de recebimento, o operador e a data e hora.
          Administradores da empresa podem exportar evidências da assinatura,
          inclusive a declaração aceita e a referência da tentativa. O aceite da
          entrega não autoriza outros usos da biometria. Quando utilizado, o PIN
          é armazenado como hash com salt. A opção impressa permite registrar o
          recebimento sem biometria.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Biometria facial</h2>
        <p>
          O cadastro facial é opcional. Cinco imagens são analisadas
          temporariamente no servidor. A referência criptografada fica separada
          da ficha. Você pode preferir PIN ou papel e pedir revisão humana. Para
          identificar repetições, o sistema mantém resumos digitais das capturas
          até a limpeza programada. O laboratório registra modalidade,
          pontuações, operador, data e classe do dispositivo.
        </p>
        <p>
          O registro da assinatura inclui data, hora, operador, método,
          resultado, informações do navegador e IP quando disponível. A exclusão
          da referência não apaga fichas já emitidas. Este aviso não substitui a
          definição de base legal específica para o uso da biometria.
        </p>
      </section>
      <section>
        <h2>Retenção e acesso</h2>
        <p>
          Solicite ao controlador os prazos de cada categoria. Acesso por
          perfil, criptografia e trilha de auditoria protegem o registro. O QR
          permite consultar a integridade. Mantenha em sigilo o código
          individual de download.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Transferência internacional</h2>
        <p>
          Os provedores de hospedagem, banco e reconhecimento podem tratar dados
          fora do Brasil conforme as regiões e os contratos escolhidos. A
          empresa deve informar os destinos, agentes e salvaguardas aplicadas e
          documentar o mecanismo de transferência antes da ativação, conforme o
          art. 33 da LGPD e a Resolução CD/ANPD nº 19/2024.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Seus direitos</h2>
        <p>
          Procure o RH ou o encarregado de dados da sua empresa para pedir
          confirmação, acesso, correção, informações sobre compartilhamento,
          revisão ou eliminação quando cabível, assim como revogação quando o
          consentimento for efetivamente a base aplicável. Use o mesmo canal
          para pedir a ficha de entrega ou reportar uso indevido.
        </p>
      </section>
      <Link className="underline" href="/termos">
        Termos de Uso
      </Link>
    </main>
  );
}
