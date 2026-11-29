//! zaeon_mercado — o marketplace da Zaeon na Solana (devnet).
//!
//! - `comprar_curso`: o curso de AUTOR. O autor recebe `total * 9 / 10` (arredondado pra baixo) e o tesouro da Zaeon o
//!   resto — a mesma conta de `lib/mercado/preco.dividir` no app.
//! - `comprar_item`: um item pago do catálogo (não tem autor): tudo pro tesouro.
//! - Cada compra cria um RECIBO (PDA `["recibo", comprador, compra_id]`, `compra_id` = os 12 bytes do id da compra no
//!   banco). O recibo só nasce uma vez: a mesma compra não é paga duas vezes, nem direto na rede; e, com o comprador na
//!   semente, ninguém cria antes dele o recibo da compra de outra pessoa.
//! - O tesouro é FIXO no programa: ninguém troca o destino da parte da Zaeon.
//! O preço continua do servidor (cotação US$ → SOL); o programa recebe o total e garante a divisão.
use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};

declare_id!("9kNZtQXrRFap2qQa7Y4Ra2ML8tagkjG1yUTM9M1AFg2V");

/// a carteira da plataforma (recebe os 10% do curso e 100% do item)
pub const TESOURO: Pubkey = pubkey!("88cajtC8Chh1tbR8aMnnkqXz9sQ73kqKmypkPakRHy59");
pub const SEMENTE_RECIBO: &[u8] = b"recibo";
pub const TIPO_CURSO: u8 = 0;
pub const TIPO_ITEM: u8 = 1;

/// a parte do autor: 90%, pra baixo (o resto é da Zaeon — a soma sempre fecha)
pub fn parte_do_autor(total: u64) -> u64 {
    ((total as u128) * 9 / 10) as u64
}

#[program]
pub mod zaeon_mercado {
    use super::*;

    pub fn comprar_curso(ctx: Context<ComprarCurso>, compra_id: [u8; 12], total: u64) -> Result<()> {
        require!(total > 0, ErroMercado::TotalZero);
        let comprador = ctx.accounts.comprador.key();
        let autor = ctx.accounts.autor.key();
        require_keys_neq!(autor, comprador, ErroMercado::AutorEhComprador);
        require_keys_neq!(autor, TESOURO, ErroMercado::AutorEhTesouro);

        let autor_lamports = parte_do_autor(total);
        let zaeon_lamports = total - autor_lamports;
        pagar(&ctx.accounts.system_program, &ctx.accounts.comprador, &ctx.accounts.autor, autor_lamports)?;
        pagar(&ctx.accounts.system_program, &ctx.accounts.comprador, &ctx.accounts.tesouro, zaeon_lamports)?;

        gravar(&mut ctx.accounts.recibo, comprador, autor, total, autor_lamports, zaeon_lamports, TIPO_CURSO, ctx.bumps.recibo)?;
        emit!(Comprado { compra_id, comprador, autor, total, autor_lamports, zaeon_lamports, tipo: TIPO_CURSO });
        Ok(())
    }

    pub fn comprar_item(ctx: Context<ComprarItem>, compra_id: [u8; 12], total: u64) -> Result<()> {
        require!(total > 0, ErroMercado::TotalZero);
        let comprador = ctx.accounts.comprador.key();
        pagar(&ctx.accounts.system_program, &ctx.accounts.comprador, &ctx.accounts.tesouro, total)?;

        gravar(&mut ctx.accounts.recibo, comprador, TESOURO, total, 0, total, TIPO_ITEM, ctx.bumps.recibo)?;
        emit!(Comprado { compra_id, comprador, autor: TESOURO, total, autor_lamports: 0, zaeon_lamports: total, tipo: TIPO_ITEM });
        Ok(())
    }
}

fn pagar<'info>(sistema: &Program<'info, System>, de: &Signer<'info>, para: &AccountInfo<'info>, lamports: u64) -> Result<()> {
    transfer(CpiContext::new(sistema.to_account_info(), Transfer { from: de.to_account_info(), to: para.clone() }), lamports)
}

#[allow(clippy::too_many_arguments)]
fn gravar(r: &mut Account<Recibo>, comprador: Pubkey, autor: Pubkey, total: u64, autor_lamports: u64, zaeon_lamports: u64, tipo: u8, bump: u8) -> Result<()> {
    r.comprador = comprador;
    r.autor = autor;
    r.total = total;
    r.autor_lamports = autor_lamports;
    r.zaeon_lamports = zaeon_lamports;
    r.tipo = tipo;
    r.quando = Clock::get()?.unix_timestamp;
    r.bump = bump;
    Ok(())
}

#[derive(Accounts)]
#[instruction(compra_id: [u8; 12])]
pub struct ComprarCurso<'info> {
    #[account(mut)]
    pub comprador: Signer<'info>,
    /// CHECK: só recebe SOL (a carteira do autor do curso; conferida contra o comprador e o tesouro)
    #[account(mut)]
    pub autor: AccountInfo<'info>,
    /// CHECK: só recebe SOL, e tem que ser o tesouro da Zaeon
    #[account(mut, address = TESOURO @ ErroMercado::TesouroErrado)]
    pub tesouro: AccountInfo<'info>,
    #[account(init, payer = comprador, space = 8 + Recibo::INIT_SPACE, seeds = [SEMENTE_RECIBO, comprador.key().as_ref(), compra_id.as_ref()], bump)]
    pub recibo: Account<'info, Recibo>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(compra_id: [u8; 12])]
pub struct ComprarItem<'info> {
    #[account(mut)]
    pub comprador: Signer<'info>,
    /// CHECK: só recebe SOL, e tem que ser o tesouro da Zaeon
    #[account(mut, address = TESOURO @ ErroMercado::TesouroErrado)]
    pub tesouro: AccountInfo<'info>,
    #[account(init, payer = comprador, space = 8 + Recibo::INIT_SPACE, seeds = [SEMENTE_RECIBO, comprador.key().as_ref(), compra_id.as_ref()], bump)]
    pub recibo: Account<'info, Recibo>,
    pub system_program: Program<'info, System>,
}

/// o RECIBO on-chain de uma compra
#[account]
#[derive(InitSpace)]
pub struct Recibo {
    pub comprador: Pubkey,
    /// o autor do curso; no item, o próprio tesouro
    pub autor: Pubkey,
    pub total: u64,
    pub autor_lamports: u64,
    pub zaeon_lamports: u64,
    /// 0 = curso de autor, 1 = item do catálogo
    pub tipo: u8,
    pub quando: i64,
    pub bump: u8,
}

#[event]
pub struct Comprado {
    pub compra_id: [u8; 12],
    pub comprador: Pubkey,
    pub autor: Pubkey,
    pub total: u64,
    pub autor_lamports: u64,
    pub zaeon_lamports: u64,
    pub tipo: u8,
}

#[error_code]
pub enum ErroMercado {
    #[msg("O total da compra tem que ser maior que zero.")]
    TotalZero,
    #[msg("O autor não compra o próprio curso.")]
    AutorEhComprador,
    #[msg("O autor do curso não pode ser o tesouro da Zaeon.")]
    AutorEhTesouro,
    #[msg("O destino da parte da Zaeon tem que ser o tesouro da Zaeon.")]
    TesouroErrado,
}

#[cfg(test)]
mod test_id {
    use super::*;

    #[test]
    fn a_parte_do_autor_e_90_pra_baixo() {
        assert_eq!(parte_do_autor(125_000_000), 112_500_000);
        assert_eq!(parte_do_autor(100_000_007), 90_000_006);
        assert_eq!(parte_do_autor(u64::MAX), ((u64::MAX as u128) * 9 / 10) as u64);
    }
}
