"""espaços (pessoal e empresa) e membros

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-08 10:30:00

Os dados deixam de ser "do usuário" e passam a ser "do espaço". Cada pessoa ganha um espaço
pessoal e continua vendo exatamente o que já tinha.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0002'
down_revision: Union[str, Sequence[str], None] = '0001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Tabela -> (regra de "não repetir" antiga, a nova, colunas dela além do espaço)
TABELAS = {
    'categorias': ('uq_categoria_usuario_nome_tipo', 'uq_categoria_espaco_nome_tipo', ['nome', 'tipo']),
    'contas': ('uq_conta_usuario_nome', 'uq_conta_espaco_nome', ['nome']),
    'cartoes': ('uq_cartao_usuario_nome', 'uq_cartao_espaco_nome', ['nome']),
    'metas': ('uq_meta_usuario_categoria', 'uq_meta_espaco_categoria', ['categoria_id']),
    'pagamentos_fatura': None,
    'transacoes': None,
}
# A 0001 criou as chaves estrangeiras sem nome. O MySQL inventa um ("categorias_ibfk_1"), que lemos
# do banco; o SQLite não guarda nenhum, então esta convenção dá um nome para o modo "batch" apagá-la.
CONVENCAO = {'fk': 'fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s'}


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table('espacos',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('nome', sa.String(length=80), nullable=False),
    sa.Column('tipo', sa.Enum('pessoal', 'empresa', name='tipoespaco', native_enum=False, length=10), nullable=False),
    sa.Column('criado_em', sa.DateTime(), server_default=sa.func.now(), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('membros',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('espaco_id', sa.Integer(), nullable=False),
    sa.Column('usuario_id', sa.Integer(), nullable=False),
    sa.Column('papel', sa.Enum('dono', 'editor', 'leitor', name='papel', native_enum=False, length=10), nullable=False),
    sa.ForeignKeyConstraint(['espaco_id'], ['espacos.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('espaco_id', 'usuario_id', name='uq_membro_espaco_usuario')
    )
    op.create_index('ix_membros_espaco_id', 'membros', ['espaco_id'], unique=False)
    op.create_index('ix_membros_usuario_id', 'membros', ['usuario_id'], unique=False)

    # Cada pessoa ganha o espaço pessoal com o MESMO id dela. Assim, nas tabelas de dados, basta
    # renomear usuario_id para espaco_id: os números já apontam para o espaço certo.
    op.execute("INSERT INTO espacos (id, nome, tipo) SELECT id, 'Pessoal', 'pessoal' FROM usuarios")
    op.execute("INSERT INTO membros (espaco_id, usuario_id, papel) SELECT id, id, 'dono' FROM usuarios")

    conexao = op.get_bind()
    for tabela, unica in TABELAS.items():
        chave = next(
            fk for fk in sa.inspect(conexao).get_foreign_keys(tabela) if fk['constrained_columns'] == ['usuario_id']
        )
        with op.batch_alter_table(tabela, naming_convention=CONVENCAO) as lote:
            # Nesta ordem por causa do MySQL: a chave estrangeira sai antes dos índices que ela usa
            lote.drop_constraint(chave['name'] or f'fk_{tabela}_usuario_id_usuarios', type_='foreignkey')
            if unica:
                lote.drop_constraint(unica[0], type_='unique')
            lote.drop_index(f'ix_{tabela}_usuario_id')
            lote.alter_column('usuario_id', new_column_name='espaco_id', existing_type=sa.Integer(), existing_nullable=False)
        # Num lote só, o Alembic ainda chama a coluna renomeada pelo nome antigo; por isso um segundo lote
        with op.batch_alter_table(tabela) as lote:
            lote.create_index(f'ix_{tabela}_espaco_id', ['espaco_id'], unique=False)
            if unica:
                lote.create_unique_constraint(unica[1], ['espaco_id', *unica[2]])
            lote.create_foreign_key(f'fk_{tabela}_espaco_id_espacos', 'espacos', ['espaco_id'], ['id'], ondelete='CASCADE')


def downgrade() -> None:
    """Downgrade schema."""
    # Um espaço de empresa com vários membros não tem um "dono único" para onde os dados voltarem.
    raise NotImplementedError('A 0002 não volta atrás: restaure o backup do banco feito antes de atualizar.')
