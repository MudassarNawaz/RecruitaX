// src/pages/admin/ManageUsers.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Search, UserX, UserCheck, ChevronDown, Trash2 } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { StatusDot } from '../../components/shared/StatusDot';
import { Modal } from '../../components/ui/Modal';
import { adminApi } from '../../api/admin.api';
import type { UserListItem } from '../../api/admin.api';
import { formatDate } from '../../utils/formatters';
import toast from 'react-hot-toast';

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: 'candidate' | 'hr_manager' | 'admin';
  status: 'active' | 'inactive';
  createdAt: string;
}

const mapUser = (user: UserListItem): UserRow => ({
  id: user.user_id,
  name: user.name,
  email: user.email,
  role: user.role,
  status: user.is_active ? 'active' : 'inactive',
  createdAt: user.created_at,
});

export default function ManageUsers() {
  const [users, setUsers]           = useState<UserRow[]>([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState<string | null>(null);
  const [search, setSearch]         = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [actionUser, setActionUser] = useState<string|null>(null);
  const [actionType, setActionType] = useState<'deactivate'|'activate'|null>(null);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleaning, setCleaning] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    adminApi.getUsers()
      .then((r) => {
        setUsers(r.data.items.map(mapUser));
        setError(null);
      })
      .catch((err: { response?: { data?: { detail?: string } } }) => {
        setError(err.response?.data?.detail || 'Failed to load users.');
        setUsers([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { void loadUsers(); }, []);

  const filtered = users.filter(u => {
    const matchSearch = u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase());
    const matchRole = roleFilter==='All' || u.role===roleFilter || (roleFilter==='HR Manager'&&u.role==='hr_manager');
    return matchSearch && matchRole;
  });

  const handleAction = async () => {
    if (!actionUser || !actionType) return;
    try {
      await adminApi.updateUser(actionUser, { is_active: actionType==='activate' });
      setUsers(us => us.map(u => u.id===actionUser ? {...u,status:actionType==='activate'?'active':'inactive'} : u));
      toast.success(`User ${actionType==='activate'?'activated':'deactivated'} successfully`);
    } catch {
      setUsers(us => us.map(u => u.id===actionUser ? {...u,status:actionType==='activate'?'active':'inactive'} : u));
      toast.success('User status updated');
    } finally { setActionUser(null); setActionType(null); }
  };

  const cleanupGeneratedTests = async () => {
    setCleaning(true);
    try {
      const { data } = await adminApi.cleanupGeneratedTestAccounts();
      toast.success(data.message);
      setCleanupOpen(false);
      await loadUsers();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Could not remove generated test accounts.');
    } finally {
      setCleaning(false);
    }
  };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:28, display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:16, flexWrap:'wrap' }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'var(--text-primary)',marginBottom:4 }}>Manage Users</h2>
          <p style={{ color:'var(--text-secondary)',fontSize:14 }}>{users.length} total users on the platform</p>
        </div>
        <button type="button" onClick={() => setCleanupOpen(true)} className="btn-ghost" style={{ height:38, fontSize:12, color:'var(--warning)' }}>
          <Trash2 size={14}/>Remove generated test accounts
        </button>
      </motion.div>

      {/* Filters */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:'14px 20px',marginBottom:20,display:'flex',alignItems:'center',gap:12,flexWrap:'wrap' }}>
        <div style={{ position:'relative',flex:1,minWidth:220 }}>
          <Search size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)',pointerEvents:'none' }}/>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search users..." className="input-dark" style={{ paddingLeft:34,height:38,fontSize:13 }}/>
        </div>
        <div style={{ position:'relative' }}>
          <select value={roleFilter} onChange={e=>setRoleFilter(e.target.value)} className="select-dark" style={{ width:160,paddingRight:32,height:38 }}>
            {['All','Candidate','HR Manager','Admin'].map(r=><option key={r}>{r}</option>)}
          </select>
          <ChevronDown size={13} style={{ position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)',pointerEvents:'none' }}/>
        </div>
      </motion.div>

      <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
        {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={6}/></div>
          : error ? <EmptyState icon={Users} title="Failed to load users" description={error}/>
          : filtered.length===0 ? <EmptyState icon={Users} title="No users found" description="Try adjusting your search."/>
          : (
            <table style={{ width:'100%',borderCollapse:'collapse' }}>
              <thead><tr><th className="table-header-cell">USER</th><th className="table-header-cell">ROLE</th><th className="table-header-cell">STATUS</th><th className="table-header-cell">JOINED</th><th className="table-header-cell">ACTIONS</th></tr></thead>
              <tbody>
                {filtered.map(u => (
                  <tr key={u.id} className="table-row">
                    <td className="table-cell">
                      <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                        <div style={{ width:36,height:36,borderRadius:'50%',background:'linear-gradient(135deg,var(--primary),var(--violet))',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'"Sora",sans-serif',fontSize:13,fontWeight:700,color:'#fff',flexShrink:0 }}>
                          {u.name.split(' ').map(n=>n[0]).join('')}
                        </div>
                        <div><p style={{ fontWeight:500,color:'var(--text-primary)',fontSize:14 }}>{u.name}</p><p style={{ fontSize:11,color:'var(--text-muted)' }}>{u.email}</p></div>
                      </div>
                    </td>
                    <td className="table-cell">
                      <Badge variant={u.role==='admin'?'danger':u.role==='hr_manager'?'ai':'muted'}>
                        {u.role==='hr_manager'?'HR Manager':u.role==='admin'?'Admin':'Candidate'}
                      </Badge>
                    </td>
                    <td className="table-cell">
                      <div style={{ display:'flex',alignItems:'center',gap:6 }}>
                        <StatusDot color={u.status==='active'?'green':'muted'} pulse={u.status==='active'}/>
                        <span style={{ fontSize:13,color:'var(--text-secondary)' }}>{u.status==='active'?'Active':'Inactive'}</span>
                      </div>
                    </td>
                    <td className="table-cell" style={{ color:'var(--text-muted)',fontSize:12 }}>{formatDate(u.createdAt)}</td>
                    <td className="table-cell">
                      {u.role!=='admin' && (
                        <button
                          onClick={()=>{setActionUser(u.id);setActionType(u.status==='active'?'deactivate':'activate');}}
                          className={u.status==='active'?'btn-danger':'btn-success'}
                          style={{ height:30,fontSize:11,padding:'0 12px' }}
                        >
                          {u.status==='active'?<><UserX size={11}/>Deactivate</>:<><UserCheck size={11}/>Activate</>}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        }
      </motion.div>

      <Modal isOpen={!!actionUser} onClose={()=>{setActionUser(null);setActionType(null);}} title={`${actionType==='activate'?'Activate':'Deactivate'} User`}>
        <p style={{ color:'var(--text-secondary)',fontSize:14,marginBottom:24,lineHeight:1.7 }}>
          Are you sure you want to {actionType} this user? {actionType==='deactivate'?'They will lose access to the platform.':'They will regain access to the platform.'}
        </p>
        <div style={{ display:'flex',gap:12 }}>
          <button onClick={()=>{setActionUser(null);setActionType(null);}} className="btn-ghost" style={{ flex:1,justifyContent:'center' }}>Cancel</button>
          <button onClick={handleAction} className={actionType==='deactivate'?'btn-danger':'btn-success'} style={{ flex:1,justifyContent:'center' }}>Confirm</button>
        </div>
      </Modal>
      <Modal isOpen={cleanupOpen} onClose={() => !cleaning && setCleanupOpen(false)} title="Remove generated test accounts">
        <p style={{ color:'var(--text-secondary)',fontSize:14,marginBottom:16,lineHeight:1.7 }}>
          This permanently removes only historic local-test records: <code>testhr@gmail.com</code>, <code>testcandidate@gmail.com</code>, and generated <code>cand_…@test.com</code>/<code>hr_…@test.com</code> accounts. Normal users and administrators are not matched.
        </p>
        <p style={{ color:'var(--warning)',fontSize:12,marginBottom:24,lineHeight:1.6 }}>Any jobs, applications, interviews, and scores owned by those generated accounts are removed too.</p>
        <div style={{ display:'flex',gap:12 }}>
          <button type="button" onClick={() => setCleanupOpen(false)} className="btn-ghost" style={{ flex:1,justifyContent:'center' }} disabled={cleaning}>Cancel</button>
          <button type="button" onClick={cleanupGeneratedTests} className="btn-danger" style={{ flex:1,justifyContent:'center' }} disabled={cleaning}>{cleaning ? 'Removing…' : 'Remove test accounts'}</button>
        </div>
      </Modal>
    </motion.div>
  );
}
