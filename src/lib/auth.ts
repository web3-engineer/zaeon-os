import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials"; 
import { MongoDBAdapter } from "@auth/mongodb-adapter";
import { clientPromise } from "@/src/lib/db";
import { MongoClient, ObjectId } from "mongodb";
import { isSuperAdmin, isSuperAdminEmail } from "@/lib/auth/roles";
import { atualizarFotoDoGoogle, fotoDoPerfil } from "@/lib/user/fotoNoLogin";
import { loginAssurance } from "@/lib/octa/android/access";
import { colecaoCodigos, conferirCodigo } from "@/lib/auth/codigoLogin";
import { appLoginLigado, colecaoApp, trocarCodigo } from "@/lib/auth/appLogin";

/**
 * A LISTA VIP MORREU AQUI: ela era uma TERCEIRA cópia da allowlist de admin (as outras em
 * lib/auth/roles.ts e app/api/admin/convites), e as três discordavam. Consequência medida:
 * `session.user.isAdmin` saía desta lista de 2 e-mails, então a conta FUNDADORA do dono era super
 * admin por roles.ts e NÃO era `isAdmin` — não via a UI de admin que uma conta secundária via. (O
 * endereço não vem escrito aqui de propósito: ele mora só em lib/auth/roles.ts, e lib/auth/roles.test.ts
 * afirma que nenhum outro arquivo o repete.) Agora existe uma fonte só: lib/auth/roles.ts, que já lê de
 * ENV (SUPER_ADMIN_EMAILS) e também aceita User.role, então mudar a lista não exige deploy.
 */

/** Skills iniciais do RPG acadêmico — mesmo shape do /api/auth/guest-register. */
const SKILLS_INICIAIS = {
    writing: { rank: "F", current: 0, next: 5, metricName: "Papers" },
    focus: { rank: "F", current: 0, next: 10, metricName: "Hours" },
    collab: { rank: "F", current: 0, next: 2, metricName: "Projects" },
    participation: { rank: "F", current: 0, next: 5, metricName: "Validations" },
};

/**
 * Provisiona a carteira custodial (Crossmint) e guarda o endereço no usuário.
 * Nunca lança: web3 não pode derrubar login. Usada pelos DOIS caminhos de entrada
 * (Google via events.createUser, e-mail via authorize).
 */
/** #686: conta de fundador/admin só entra pelo Google — nem recebe código por e-mail */
export async function entraSoPeloGoogle(email: string): Promise<boolean> {
    if (isSuperAdminEmail(email)) return true;
    const client = (await clientPromise) as MongoClient;
    const u = await client.db().collection("users").findOne({ email }, { projection: { role: 1 } });
    const papel = String(u?.role || "").toLowerCase();
    return papel === "super_admin" || papel === "admin";
}

async function provisionarWallet(email: string, userId?: string | null): Promise<void> {
    try {
        const { ensureCustodialWallet } = await import("@/lib/solana/wallet");
        const { address, reason } = await ensureCustodialWallet(email);
        if (!address) {
            console.warn("[auth] wallet custodial nao provisionada:", reason);
            return;
        }
        const client = (await clientPromise) as MongoClient;
        const filter = userId && ObjectId.isValid(userId) ? { _id: new ObjectId(userId) } : { email };
        await client.db().collection("users").updateOne(
            filter as any,
            { $set: { solanaWallet: address, solanaWalletAt: new Date() } },
        );
    } catch (e) {
        console.warn("[auth] falha ao provisionar wallet custodial:", e);
    }
}

/**
 * A ENTRADA DO APP DE COMPUTADOR (lib/auth/appLogin.ts): troca o código de uso único + o segredo do app pela conta.
 * A pessoa já provou quem é no navegador do sistema (Google ou código por e-mail); aqui a janela do app só recebe a sessão
 * dela — por isso vale para qualquer papel, inclusive fundador/admin, que entram pelo Google lá. O que NÃO vem junto é a
 * marca `google_verified` (jwt callback): ela só nasce de um login direto no Google.
 * No máximo 5 trocas por minuto por IP (o código tem 256 bits; o limite é só contra martelada).
 */
export async function entrarPeloApp(
    credentials: Record<string, unknown> | undefined,
    req?: { headers?: Record<string, unknown> },
): Promise<{ id: string; name?: string | null; email: string; role?: string } | null> {
    if (!appLoginLigado()) return null;
    try {
        const { guard } = await import("@/src/lib/ratelimit");
        const ip = String(req?.headers?.["x-forwarded-for"] ?? req?.headers?.["x-real-ip"] ?? "");
        const rl = await guard(new Request("http://app.login", { headers: ip ? { "x-forwarded-for": ip } : {} }), "app-trocar", "login-app");
        if (!rl.ok) return null;
    } catch { /* o limitador nunca derruba o login */ }

    const userId = await trocarCodigo(await colecaoApp(), credentials?.codigo, credentials?.segredo);
    if (!userId || !ObjectId.isValid(userId)) return null;
    const client = (await clientPromise) as MongoClient;
    const u = await client.db().collection("users").findOne({ _id: new ObjectId(userId) });
    if (!u?.email) return null;
    return { id: u._id.toString(), name: u.name, email: u.email, role: u.role };
}

export const authOptions: NextAuthOptions = {
    adapter: MongoDBAdapter(clientPromise),
    providers: [
        GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            checks: ['pkce', 'state'],
        }),
        
        // ── ENTRADA POR E-MAIL (código de 6 números no e-mail — #686) ─────────
        // Antes bastava digitar o e-mail: quem sabia o e-mail de alguém entrava na conta dela. Agora a pessoa
        // pede o código (/api/auth/codigo), recebe na caixa de entrada e só entra — ou a conta só nasce — com ele.
        // Um campo e pronto. Não depende de DNS, de console do Google nem de servidor
        // de e-mail — é o caminho que funciona sempre, inclusive pra testar em produção
        // enquanto o domínio novo sobe. Quem ainda não existe nasce aqui, com a mesma
        // "shadow account" do /api/auth/guest-register.
        //
        // Fundadores/admins NÃO entram por aqui, de propósito: sem senha, bastaria saber
        // o e-mail do dono pra virar dono. Essas contas entram pelo Google.
        CredentialsProvider({
            name: "E-mail",
            credentials: {
                email: { label: "Email", type: "text" },
                codigo: { label: "Código", type: "text" }
            },
            async authorize(credentials) {
                const email = (credentials?.email || "").trim().toLowerCase();
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
                if (isSuperAdminEmail(email)) return null;
                // #686: sem o código certo, não entra nem cria conta
                if (!(await conferirCodigo(await colecaoCodigos(), email, String(credentials?.codigo ?? "").trim()))) return null;

                const client = (await clientPromise) as MongoClient;
                const db = client.db();
                const users = db.collection("users");

                const existing = await users.findOne({ email });
                if (existing) {
                    // 🔒 SEGURANCA: a lista de e-mails fechava so os donos conhecidos.
                    // Uma conta pode ter virado admin DEPOIS, pelo painel — e ai o login sem
                    // senha entrava nela. O papel gravado no banco e a fonte da verdade.
                    const papel = String(existing.role || "").toLowerCase();
                    if (papel === "super_admin" || papel === "admin") return null;

                    return {
                        id: existing._id.toString(),
                        name: existing.name,
                        email: existing.email,
                        // A imagem fica no banco — o cookie não carrega foto (ver jwt callback).
                        role: existing.role,
                    } as any;
                }

                // Conta nova: nome provisório vem do próprio e-mail; o onboarding refina depois.
                const agora = new Date();
                const doc = {
                    name: email.split("@")[0],
                    email,
                    emailVerified: null,
                    image: null,
                    role: "student",
                    kycStatus: "pending",
                    academicLevel: "Guest",
                    institution: "Guest",
                    skills: SKILLS_INICIAIS,
                    createdAt: agora,
                    updatedAt: agora,
                };
                const { insertedId } = await users.insertOne(doc as any);
                const id = insertedId.toString();

                // Carteira no 1º login, igual ao caminho do Google. Não bloqueia a entrada.
                await provisionarWallet(email, id);

                return { id, name: doc.name, email, role: doc.role } as any;
            }
        }),

        // ── ENTRADA DO APP DE COMPUTADOR (só com APP_LOGIN=1) ─────────────────
        // A janela do app chama signIn("app", { codigo, segredo }). Sem a chave, o provedor nem existe.
        ...(appLoginLigado() ? [CredentialsProvider({
            id: "app",
            name: "App",
            credentials: { codigo: { label: "Código", type: "text" }, segredo: { label: "Segredo", type: "text" } },
            authorize: (credentials, req) => entrarPeloApp(credentials, req) as any,
        })] : []),
    ],
    session: { strategy: "jwt" },
    // Porta da frente própria: erro do OAuth volta pra /login?error=... em português,
    // em vez da tela genérica do NextAuth em inglês.
    pages: { signIn: "/login", error: "/login" },
    callbacks: {
        // CADASTRO ABERTO: qualquer conta Google entra e a conta nasce no mesmo login.
        // (O gate de convite — cookie convite_session → pending_registrations — saiu de
        // cena: a lista de espera virou onboarding, não porteiro. Ver PR do login v2.)
        async signIn({ user }) {
            return Boolean((user?.email || "").trim());
        },
        async jwt({ token, user, account, profile }) {
            if (user) {
                token.reaIdentity = loginAssurance(account, profile);
                token.id = user.id;
                token.email = user.email;
                // @ts-ignore
                token.role = user.role || "student";
            }
            
            // 🔥 BLINDAGEM MÁXIMA: Garante que NENHUMA imagem entre no token,
            // nem do Google, nem de lugar nenhum. 
            // O cookie nunca passará de 1KB.
            delete token.picture;
            delete token.image;
            
            return token;
        },
        async session({ session, token }) {
            if (session?.user && token.email) {
                const client = (await clientPromise) as MongoClient;
                const db = client.db();
                
                const dbUser = await db.collection("users").findOne({ email: token.email });
                
                if (dbUser) {
                    // Legacy/email-only sessions do not gain APK proof access. Only
                    // a fresh verified provider login can establish this JWT claim.
                    (session.user as any).reaIdentity = token.id === dbUser._id.toString() && token.reaIdentity === "google_verified" ? "google_verified" : "unverified";
                    (session.user as any).reaUserId = (session.user as any).reaIdentity === "google_verified" ? dbUser._id.toString() : undefined;
                    session.user.name = dbUser.name || session.user.name;
                    // 🔥 Aqui nós pegamos a foto gigante DIRETO DO BANCO para mostrar na tela, 
                    // sem precisar trafegar ela no Cookie!
                    session.user.image = dbUser.image || null;
                    // @ts-ignore
                    session.user.role = dbUser.role || "student";
                    // @ts-ignore
                    session.user.course = dbUser.course || "";
                    // @ts-ignore
                    session.user.academicLevel = dbUser.academicLevel || "Graduação";
                    // @ts-ignore
                    session.user.gender = dbUser.gender || "unspecified";
                    
                    const userEmail = token.email.toLowerCase();
                    // @ts-ignore
                    session.user.isAdmin = isSuperAdmin({ email: userEmail, role: dbUser.role });
                }
            }
            return session;
        }
    },
    events: {
        // 1º LOGIN = 1ª CARTEIRA. Cria a wallet custodial (Crossmint, por e-mail) e guarda
        // em users.solanaWallet — sem seed phrase, sem extensão, sem gas: o aluno nem vê.
        // Assim a 1ª conquista já cunha na hora, em vez de esperar ele "criar uma wallet".
        // Sem CROSSMINT_SERVER_KEY ou com a API fora do ar, degrada em silêncio: o login
        // NUNCA quebra por causa de web3 (mesma filosofia de lib/solana/credentials.ts).
        async createUser({ user }) {
            const email = (user?.email || "").toLowerCase();
            if (!email) return;
            await provisionarWallet(email, user.id);
        },
        // #438: a cada login com o Google, a foto do Gmail atualiza na Zaeon (antes só no 1º login) — a não ser
        // que a pessoa tenha posto uma foto própria. Best-effort: nunca derruba o login (lib/user/fotoNoLogin.ts).
        async signIn({ user, account, profile }) {
            await atualizarFotoDoGoogle(
                { provider: account?.provider, email: user?.email, picture: fotoDoPerfil(profile) },
                {
                    lerFoto: async (email) => {
                        const db = ((await clientPromise) as MongoClient).db();
                        const u = await db.collection("users").findOne({ email }, { projection: { image: 1 } });
                        return typeof u?.image === "string" ? u.image : null;
                    },
                    salvarFoto: async (email, image) => {
                        const db = ((await clientPromise) as MongoClient).db();
                        await db.collection("users").updateOne({ email }, { $set: { image } });
                    },
                },
            );
        },
    },
    secret: process.env.NEXTAUTH_SECRET,
};
