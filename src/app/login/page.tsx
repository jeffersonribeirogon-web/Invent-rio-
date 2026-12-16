
"use client";

import { useState, FormEvent } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useFirebase } from "@/firebase/provider";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { Loader2, Package } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { auth } = useFirebase();
  const router = useRouter();
  const { toast } = useToast();

  const handleAuthAction = async (
    action: "login" | "signup",
    e?: FormEvent
  ) => {
    e?.preventDefault();
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      toast({
        variant: "destructive",
        title: "Campos obrigatórios",
        description: "Informe seu e-mail e senha para continuar.",
      });
      return;
    }

    if (action === "signup" && password.length < 6) {
      toast({
        variant: "destructive",
        title: "Senha inválida",
        description: "A senha deve ter pelo menos 6 caracteres.",
      });
      return;
    }

    setIsLoading(true);
    try {
      if (action === "login") {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
        toast({ title: "Login bem-sucedido!" });
      } else {
        await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        toast({ title: "Conta criada com sucesso!" });
      }
      router.push("/");
    } catch (error: any) {
      console.error("Erro na autenticação:", error);
      const errorCode = error?.code as string | undefined;
      const errorMessage =
        errorCode === "auth/email-already-in-use"
          ? "Este e-mail já está em uso."
          : errorCode === "auth/invalid-credential" ||
            errorCode === "auth/user-not-found" ||
            errorCode === "auth/wrong-password"
          ? "E-mail ou senha inválidos. Verifique seus dados ou crie uma nova conta."
          : errorCode === "auth/invalid-email"
          ? "O formato do e-mail informado é inválido."
          : errorCode === "auth/missing-password"
          ? "Por favor, informe sua senha."
          : errorCode === "auth/weak-password"
          ? "A senha deve ter pelo menos 6 caracteres."
          : errorCode === "auth/too-many-requests"
          ? "Muitas tentativas. Aguarde alguns instantes e tente novamente."
          : errorCode === "auth/network-request-failed"
          ? "Falha de conexão. Verifique sua internet e tente novamente."
          : "Ocorreu um erro ao autenticar. Tente novamente.";
      toast({
        variant: "destructive",
        title: `Erro ao ${action === "login" ? "entrar" : "criar conta"}`,
        description: errorMessage,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="relative flex items-center justify-center min-h-svh p-4">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-6 text-center">
          <div className="flex-shrink-0 ios-glass-focus p-3.5 rounded-2xl mb-4">
            <Package className="h-9 w-9" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Inventário de Compostos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Acesse sua conta para continuar
          </p>
        </div>
        <Tabs defaultValue="login" className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-3">
            <TabsTrigger value="login">Entrar</TabsTrigger>
            <TabsTrigger value="register">Criar Conta</TabsTrigger>
          </TabsList>
          <TabsContent value="login">
            <Card>
              <form onSubmit={(e) => handleAuthAction("login", e)}>
                <CardHeader>
                  <CardTitle>Login</CardTitle>
                  <CardDescription>
                    Entre com seu e-mail e senha para acessar o sistema.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">E-mail</Label>
                    <Input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      placeholder="seu@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="login-password">Senha</Label>
                    <Input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="Sua senha"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                </CardContent>
                <CardFooter>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isLoading}
                  >
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Entrar
                  </Button>
                </CardFooter>
              </form>
            </Card>
          </TabsContent>
          <TabsContent value="register">
            <Card>
              <form onSubmit={(e) => handleAuthAction("signup", e)}>
                <CardHeader>
                  <CardTitle>Criar Conta</CardTitle>
                  <CardDescription>
                    Crie uma nova conta para salvar seu inventário na nuvem.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="register-email">E-mail</Label>
                    <Input
                      id="register-email"
                      type="email"
                      autoComplete="email"
                      placeholder="seu@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-password">Senha</Label>
                    <Input
                      id="register-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Crie uma senha forte"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                </CardContent>
                <CardFooter>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isLoading}
                  >
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Criar Conta
                  </Button>
                </CardFooter>
              </form>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}
