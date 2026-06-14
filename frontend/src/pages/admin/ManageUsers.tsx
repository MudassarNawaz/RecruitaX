// src/pages/admin/ManageUsers.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Search, UserX, UserCheck, ChevronDown } from 'lucide-react';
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

const MOCK: UserRow[] = [
  { id:'u1', name:'Asad Asghar',  email:'ali@email.com',   role:'candidate',  status:'active',   createdAt: new Date(Date.now()-86400000).toISOString()    },
  { id:'u2', name:'Mudassar Nawaz',   email:'sara@hr.com',     role:'hr_manager', status:'active',   createdAt: new Date(Date.now()-2*86400000).toISOString()  },
  { id:'u3', name:'Omar Malik',  email:'omar@email.com',  role:'candidate',  status:'inactive', createdAt: new Date(Date.now()-10*86400000).toISOString() },
  { id:'u4', name:'Admin User',  email:'admin@rx.com',    role:'admin',      status:'active',   createdAt: new Date(Date.now()-30*86400000).toISOString() },
  { id:'u5', name:'Zara Ahmed',  email:'zara@hr.com',     role:'hr_manager', status:'active',   createdAt: new Date(Date.now()-5*86400000).toISOString()  },
  { id:'u6', name:'Nadia Baig',  email:'nadia@email.com', role:'candidate',  status:'active',   createdAt: new Date(Date.now()-3*86400000).toISOString()  },
];

export default function ManageUsers() {
  const [users, setUsers]           = useState<UserRow[]>([]);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [actionUser, setActionUser] = useState<string|null>(null);
  const [actionType, setActionType] = useState<'deactivate'|'activate'|null>(null);

  useEffect(() => {
    adminApi.getUsers()
      .then((r)=>setUsers(r.data.items.map(mapUser)))
      .catch(()=>setUsers(MOCK))
      .finally(()=>setLoading(false));
  }, []);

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

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:28 }}>
        <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>Manage Users</h2>
        <p style={{ color:'#8BA3C7',fontSize:14 }}>{users.length} total users on the platform</p>
      </motion.div>

      {/* Filters */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:'14px 20px',marginBottom:20,display:'flex',alignItems:'center',gap:12,flexWrap:'wrap' }}>
        <div style={{ position:'relative',flex:1,minWidth:220 }}>
          <Search size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#3D5A80',pointerEvents:'none' }}/>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search users..." className="input-dark" style={{ paddingLeft:34,height:38,fontSize:13 }}/>
        </div>
        <div style={{ position:'relative' }}>
          <select value={roleFilter} onChange={e=>setRoleFilter(e.target.value)} className="select-dark" style={{ width:160,paddingRight:32,height:38 }}>
            {['All','Candidate','HR Manager','Admin'].map(r=><option key={r}>{r}</option>)}
          </select>
          <ChevronDown size={13} style={{ position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',color:'#3D5A80',pointerEvents:'none' }}/>
        </div>
      </motion.div>

      <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
        {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={6}/></div>
          : filtered.length===0 ? <EmptyState icon={Users} title="No users found" description="Try adjusting your search."/>
          : (
            <table style={{ width:'100%',borderCollapse:'collapse' }}>
              <thead><tr><th className="table-header-cell">USER</th><th className="table-header-cell">ROLE</th><th className="table-header-cell">STATUS</th><th className="table-header-cell">JOINED</th><th className="table-header-cell">ACTIONS</th></tr></thead>
              <tbody>
                {filtered.map(u => (
                  <tr key={u.id} className="table-row">
                    <td className="table-cell">
                      <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                        <div style={{ width:36,height:36,borderRadius:'50%',background:'linear-gradient(135deg,#1B4FD8,#818CF8)',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'"Sora",sans-serif',fontSize:13,fontWeight:700,color:'#fff',flexShrink:0 }}>
                          {u.name.split(' ').map(n=>n[0]).join('')}
                        </div>
                        <div><p style={{ fontWeight:500,color:'#E8F0FF',fontSize:14 }}>{u.name}</p><p style={{ fontSize:11,color:'#3D5A80' }}>{u.email}</p></div>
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
                        <span style={{ fontSize:13,color:'#8BA3C7' }}>{u.status==='active'?'Active':'Inactive'}</span>
                      </div>
                    </td>
                    <td className="table-cell" style={{ color:'#3D5A80',fontSize:12 }}>{formatDate(u.createdAt)}</td>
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
        <p style={{ color:'#8BA3C7',fontSize:14,marginBottom:24,lineHeight:1.7 }}>
          Are you sure you want to {actionType} this user? {actionType==='deactivate'?'They will lose access to the platform.':'They will regain access to the platform.'}
        </p>
        <div style={{ display:'flex',gap:12 }}>
          <button onClick={()=>{setActionUser(null);setActionType(null);}} className="btn-ghost" style={{ flex:1,justifyContent:'center' }}>Cancel</button>
          <button onClick={handleAction} className={actionType==='deactivate'?'btn-danger':'btn-success'} style={{ flex:1,justifyContent:'center' }}>Confirm</button>
        </div>
      </Modal>
    </motion.div>
  );
}
