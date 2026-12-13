import { acceptance } from "@/lib/acceptance";
import Link from "next/link";

export const metadata = { title: "Política de Privacidade | Previna-se EPI" };

export default function Privacidade() {
  return (
    <main className="card mx-auto my-6 max-w-3xl space-y-5 p-6 sm:my-12 sm:p-10">
      <h1 className="text-2xl font-bold">Política de Privacidade</h1>
      <p>Aviso de assinatura · {acceptance.version}</p><p>{acceptance.notice}</p>
      <p>O Previna-se EPI registra o fornecimento de equipamentos de proteção individual. A empresa responsável pela entrega define a finalidade, as bases legais, os prazos e os canais para exercício dos direitos. Peça ao RH ou ao encarregado de dados da sua empresa a identificação e o contato do controlador.</p>
      <section className="space-y-2">
        <h2 className="font-semibold">Dados do registro de entrega</h2>
        <p>A ficha pode conter nome, matrícula, empresa, equipamentos, CA, quantidade e data de entrega. Na assinatura eletrônica, o sistema registra a declaração de recebimento, o operador e a data e hora. Administradores da empresa podem exportar evidências da assinatura, inclusive a declaração aceita e a referência da tentativa. O aceite da entrega não autoriza outros usos da biometria. Quando utilizado, o PIN é armazenado como hash com salt. A opção impressa permite registrar o recebimento sem biometria.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Biometria facial</h2>
        <p>No piloto local, cinco imagens por tentativa são processadas temporariamente no servidor do Previna-Se. A aplicação guarda a referência biométrica criptografada até remoção pelo administrador. O histórico de entregas, os movimentos solicitados, o operador e os horários podem permanecer após a remoção. Solicite revisão, remoção ou a opção em papel ao responsável da empresa.</p>
        <p>Quando a empresa seleciona a Didit, a imagem é processada no ambiente da Didit para cadastro supervisionado, prova de vida e comparação facial. A empresa registra identificadores de sessão, resultados e horários. Desativar o vínculo no portal não exclui dados na Didit. Peça ao responsável o aviso específico com informações sobre retenção, transferência e exclusão antes do cadastro. A via em papel continua disponível.</p>
        <p>Quando a empresa seleciona o FACEIO, a câmera é usada pelo widget FACEIO. O motor configurado para reconhecimento é o PixLab Insight. O Previna-se armazena o identificador facial de forma criptografada e mantém uma referência pseudonimizada para detectar vínculos duplicados. As rotas do Previna-se recebem o identificador e metadados mínimos de cadastro. Imagens e vídeos da câmera são tratados pelo serviço de reconhecimento conforme a configuração e o contrato adotados pela empresa.</p>
        <p>A assinatura com FACEIO é opcional. A ficha registra o método, a referência da tentativa e os horários de início e de confirmação pelo servidor. O recebimento pode ser confirmado na ficha impressa. A leitura deste aviso e o aceite da entrega têm finalidades distintas. Antes de habilitar o módulo, a empresa deve documentar a hipótese aplicável do art. 11 da LGPD e disponibilizar seu aviso complementar.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Retenção e segurança</h2>
        <p>A conferência presencial registra as palavras do desafio, o operador e os horários. Não grava áudio da resposta. Os PDFs históricos arquivados preservam os dados cadastrais da emissão. A empresa define os prazos de retenção da ficha, da biometria, dos registros de cadastro e dos backups conforme a finalidade e as obrigações aplicáveis. A exclusão do cadastro FACEIO solicita a eliminação ao fornecedor e desvincula o identificador no Previna-se após confirmação de sua ausência ou exclusão. As evidências de entrega seguem a política própria de retenção. O histórico de auditoria registra referências internas, horários, operador e eventos de cadastro, assinatura, interrupção e exportação. A empresa deve definir prazos de retenção e o procedimento de descarte controlado desses registros. O acesso às fichas completas é restrito à empresa, e a consulta pública pelo QR exibe o status de integridade do registro.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Transferência internacional</h2>
        <p>Os provedores de hospedagem, banco e reconhecimento podem tratar dados fora do Brasil conforme as regiões e os contratos escolhidos. A empresa deve informar os destinos, agentes e salvaguardas aplicadas e documentar o mecanismo de transferência antes da ativação, conforme o art. 33 da LGPD e a Resolução CD/ANPD nº 19/2024.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Seus direitos</h2>
        <p>Procure o RH ou o encarregado de dados da sua empresa para pedir confirmação, acesso, correção, informações sobre compartilhamento, revisão ou eliminação quando cabível, assim como revogação quando o consentimento for efetivamente a base aplicável. Use o mesmo canal para pedir a ficha de entrega ou reportar uso indevido.</p>
      </section>
      <Link className="underline" href="/termos">Termos de Uso</Link>
    </main>
  );
}
